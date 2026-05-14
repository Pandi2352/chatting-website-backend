import { Router, Request, Response } from 'express'
import bcrypt from 'bcrypt'

import { UserModel, toPublicUser } from '../models/User'
import { issueOtp, consumeOtp } from '../services/otp'
import { signToken } from '../services/jwt'
import { BCRYPT_ROUNDS } from '../config'

const router = Router()

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
const USERNAME_RE = /^[A-Za-z0-9_-]{3,32}$/
const MAX_USERNAME = 32

function normalizeEmail(email: unknown): string | null {
  if (typeof email !== 'string') return null
  const trimmed = email.trim().toLowerCase()
  return EMAIL_RE.test(trimmed) ? trimmed : null
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

async function generateUsernameSuggestions(base: string, count = 5): Promise<string[]> {
  const fit = (s: string) => s.length >= 3 && s.length <= MAX_USERNAME
  const trimmed = base.length > 24 ? base.slice(0, 24) : base
  const candidates = new Set<string>()

  for (let i = 1; i <= 9; i++) candidates.add(`${trimmed}${i}`)
  for (let i = 0; i < 8; i++) candidates.add(`${trimmed}${randomInt(10, 99)}`)
  for (let i = 0; i < 8; i++) candidates.add(`${trimmed}_${randomInt(1, 99)}`)
  for (let i = 0; i < 6; i++) candidates.add(`${trimmed}${randomInt(100, 999)}`)
  candidates.add(`real_${trimmed}`)
  candidates.add(`${trimmed}_official`)
  candidates.add(`the_${trimmed}`)

  const pool = [...candidates].filter(fit)
  if (pool.length === 0) return []

  const taken = await UserModel.find(
    { username: { $in: pool } },
    { username: 1, _id: 0 }
  ).lean<{ username: string }[]>()
  const takenSet = new Set(taken.map((t) => t.username))

  const available: string[] = []
  for (const c of pool) {
    if (!takenSet.has(c)) {
      available.push(c)
      if (available.length >= count) break
    }
  }
  return available
}

router.get('/check-username', async (req: Request, res: Response) => {
  try {
    const username = typeof req.query.username === 'string' ? req.query.username.trim() : ''
    if (!USERNAME_RE.test(username)) {
      return res
        .status(400)
        .send({ error: 'Invalid username format', available: false, suggestions: [] })
    }

    const existing = await UserModel.findOne({ username }).lean<{ username: string }>()
    if (!existing) {
      return res.send({ available: true, suggestions: [] })
    }

    const suggestions = await generateUsernameSuggestions(username)
    return res.send({ available: false, suggestions })
  } catch (err) {
    console.error('GET /api/auth/check-username failed:', err)
    return res
      .status(500)
      .send({ error: 'Failed to check username', available: false, suggestions: [] })
  }
})

router.post('/signup', async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email)
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (!email) return res.status(400).send({ error: 'Invalid email' })
    if (!USERNAME_RE.test(username)) {
      return res
        .status(400)
        .send({ error: 'Username must be 3-32 chars, letters/numbers/dashes/underscores' })
    }
    if (password.length < 8) {
      return res.status(400).send({ error: 'Password must be at least 8 characters' })
    }

    const existing = await UserModel.findOne({ $or: [{ email }, { username }] })

    if (existing) {
      if (existing.isVerified) {
        return res.status(409).send({ error: 'Email or username already in use' })
      }
      if (existing.email !== email || existing.username !== username) {
        return res.status(409).send({ error: 'Email or username already in use' })
      }
      existing.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
      await existing.save()
      await issueOtp(email)
      return res.status(200).send({ message: 'Verification code sent', email })
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
    await UserModel.create({ email, username, passwordHash, isVerified: false })
    await issueOtp(email)

    return res.status(201).send({ message: 'Verification code sent', email })
  } catch (err) {
    console.error('POST /api/auth/signup failed:', err)
    return res.status(500).send({ error: 'Failed to sign up' })
  }
})

router.post('/verify-otp', async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email)
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : ''

    if (!email) return res.status(400).send({ error: 'Invalid email' })
    if (!/^\d{6}$/.test(code)) return res.status(400).send({ error: 'Invalid code format' })

    const user = await UserModel.findOne({ email })
    if (!user) return res.status(404).send({ error: 'User not found' })

    if (user.isVerified) {
      const token = signToken({ username: user.username, email: user.email })
      return res.status(200).send({ user: toPublicUser(user), token })
    }

    const ok = await consumeOtp(email, code)
    if (!ok) return res.status(400).send({ error: 'Invalid or expired code' })

    user.isVerified = true
    await user.save()

    const token = signToken({ username: user.username, email: user.email })
    return res.status(200).send({ user: toPublicUser(user), token })
  } catch (err) {
    console.error('POST /api/auth/verify-otp failed:', err)
    return res.status(500).send({ error: 'Failed to verify code' })
  }
})

router.post('/resend-otp', async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email)
    if (!email) return res.status(400).send({ error: 'Invalid email' })

    const user = await UserModel.findOne({ email })
    if (!user) return res.status(404).send({ error: 'User not found' })
    if (user.isVerified) return res.status(409).send({ error: 'Email already verified' })

    await issueOtp(email)
    return res.status(200).send({ message: 'Verification code sent', email })
  } catch (err) {
    console.error('POST /api/auth/resend-otp failed:', err)
    return res.status(500).send({ error: 'Failed to resend code' })
  }
})

router.post('/forgot-password', async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email)
    const genericResponse = {
      message: 'If an account exists for that email, a reset code has been sent.',
    }

    if (!email) {
      return res.status(200).send(genericResponse)
    }

    const user = await UserModel.findOne({ email })
    if (user) {
      await issueOtp(email, 'password-reset')
    }

    return res.status(200).send({ ...genericResponse, email })
  } catch (err) {
    console.error('POST /api/auth/forgot-password failed:', err)
    return res.status(500).send({ error: 'Failed to send reset code' })
  }
})

router.post('/reset-password', async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email)
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : ''
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : ''

    if (!email) return res.status(400).send({ error: 'Invalid email' })
    if (!/^\d{6}$/.test(code)) return res.status(400).send({ error: 'Invalid code format' })
    if (newPassword.length < 8) {
      return res.status(400).send({ error: 'Password must be at least 8 characters' })
    }

    const ok = await consumeOtp(email, code, 'password-reset')
    if (!ok) return res.status(400).send({ error: 'Invalid or expired code' })

    const user = await UserModel.findOne({ email })
    if (!user) return res.status(400).send({ error: 'Invalid or expired code' })

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
    user.isVerified = true
    await user.save()

    const token = signToken({ username: user.username, email: user.email })
    return res.status(200).send({ user: toPublicUser(user), token })
  } catch (err) {
    console.error('POST /api/auth/reset-password failed:', err)
    return res.status(500).send({ error: 'Failed to reset password' })
  }
})

router.post('/login', async (req: Request, res: Response) => {
  try {
    const identifierRaw =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim()
        : typeof req.body?.email === 'string'
          ? req.body.email.trim()
          : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (!identifierRaw || !password) {
      return res.status(400).send({ error: 'Email/username and password are required' })
    }

    const looksLikeEmail = identifierRaw.includes('@')
    const query = looksLikeEmail
      ? { email: identifierRaw.toLowerCase() }
      : { username: identifierRaw }

    const user = await UserModel.findOne(query)
    if (!user) return res.status(401).send({ error: 'Invalid credentials' })

    const ok = await bcrypt.compare(password, user.passwordHash)
    if (!ok) return res.status(401).send({ error: 'Invalid credentials' })

    if (!user.isVerified) {
      await issueOtp(user.email)
      return res
        .status(403)
        .send({ error: 'Email not verified', requiresVerification: true, email: user.email })
    }

    const token = signToken({ username: user.username, email: user.email })
    return res.status(200).send({ user: toPublicUser(user), token })
  } catch (err) {
    console.error('POST /api/auth/login failed:', err)
    return res.status(500).send({ error: 'Failed to log in' })
  }
})

export default router
