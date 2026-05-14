import { Request, Response, NextFunction } from 'express'

import { verifyToken, JwtPayload } from '../services/jwt'

declare module 'express-serve-static-core' {
  interface Request {
    user?: JwtPayload
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!token) {
    res.status(401).send({ error: 'Unauthorized' })
    return
  }
  const payload = verifyToken(token)
  if (!payload) {
    res.status(401).send({ error: 'Invalid or expired token' })
    return
  }
  req.user = payload
  next()
}
