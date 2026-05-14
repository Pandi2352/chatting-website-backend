import { Schema, model, HydratedDocument } from 'mongoose'

export type OtpPurpose = 'email-verify' | 'password-reset'

export interface IOtp {
  email: string
  code: string
  purpose: OtpPurpose
  expiresAt: Date
  used: boolean
  createdAt?: Date
  updatedAt?: Date
}

const otpSchema = new Schema<IOtp>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    code: { type: String, required: true },
    purpose: { type: String, required: true, default: 'email-verify' },
    expiresAt: { type: Date, required: true, expires: 0 },
    used: { type: Boolean, default: false },
  },
  { timestamps: true }
)

otpSchema.index({ email: 1, purpose: 1 })

export type OtpDoc = HydratedDocument<IOtp>
export const OtpModel = model<IOtp>('Otp', otpSchema)
