import * as dotenv from 'dotenv'

dotenv.config()

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required env var: ${name}`)
  }
  return value
}

export const PORT = Number(process.env.PORT) || 5000
export const CLIENT_HOST = process.env.CLIENT_HOST || 'http://localhost:3000'
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/chat'

export const SMTP_HOST = requireEnv('SMTP_HOST')
export const SMTP_PORT = Number(process.env.SMTP_PORT) || 587
export const SMTP_USER = requireEnv('SMTP_USER')
export const SMTP_PASS = requireEnv('SMTP_PASS')
export const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER

export const OTP_TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES) || 10
export const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 10

export const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me-in-production'
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

if (!process.env.JWT_SECRET) {
  console.warn(
    '[config] JWT_SECRET not set — using insecure dev default. Set JWT_SECRET in .env for production.'
  )
}
