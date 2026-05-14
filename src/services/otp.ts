import crypto from 'crypto'

import { OtpModel, OtpPurpose } from '../models/Otp'
import { OTP_TTL_MINUTES } from '../config'
import { sendOtpEmail } from './mail'

function generateCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')
}

export async function issueOtp(email: string, purpose: OtpPurpose = 'email-verify'): Promise<void> {
  await OtpModel.deleteMany({ email, purpose })

  const code = generateCode()
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000)

  await OtpModel.create({ email, code, purpose, expiresAt, used: false })
  await sendOtpEmail(email, code)
}

export async function consumeOtp(
  email: string,
  code: string,
  purpose: OtpPurpose = 'email-verify'
): Promise<boolean> {
  const otp = await OtpModel.findOne({ email, code, purpose, used: false })
  if (!otp) return false
  if (otp.expiresAt.getTime() < Date.now()) return false

  otp.used = true
  await otp.save()
  return true
}
