import nodemailer, { Transporter } from 'nodemailer'

import {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_USER,
  SMTP_PASS,
  SMTP_FROM,
  OTP_TTL_MINUTES,
} from '../config'

let transporter: Transporter | null = null

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  }
  return transporter
}

export async function verifyMailConnection(): Promise<void> {
  await getTransporter().verify()
  console.log(`SMTP ready: ${SMTP_USER}@${SMTP_HOST}:${SMTP_PORT}`)
}

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  const subject = `Your Chat App verification code: ${code}`
  const text = `Your verification code is ${code}.\n\nIt expires in ${OTP_TTL_MINUTES} minutes. If you did not request this, ignore this email.`
  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;">
      <h2 style="color:#4742db;">Verify your email</h2>
      <p>Your verification code is:</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:6px;background:#f3f4f6;padding:16px;border-radius:8px;text-align:center;">${code}</div>
      <p style="color:#6b7280;font-size:14px;margin-top:16px;">Expires in ${OTP_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>
    </div>
  `

  await getTransporter().sendMail({
    from: SMTP_FROM,
    to,
    subject,
    text,
    html,
  })
}
