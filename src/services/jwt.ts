import jwt, { SignOptions } from 'jsonwebtoken'

import { JWT_SECRET, JWT_EXPIRES_IN } from '../config'

export interface JwtPayload {
  username: string
  email: string
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as SignOptions)
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET)
    if (typeof decoded === 'string') return null
    const { username, email } = decoded as { username?: unknown; email?: unknown }
    if (typeof username !== 'string' || typeof email !== 'string') return null
    return { username, email }
  } catch {
    return null
  }
}
