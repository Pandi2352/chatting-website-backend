import express, { Express, Request, Response } from 'express'
import * as http from 'http'
import { Server as SocketIOServer } from 'socket.io'
import cors from 'cors'

import { User, Message, Session } from './types'
import { getUniqueUsersOnlineByUsername } from './utilities'
import { PORT, CLIENT_HOST } from './config'
import { connectDB, disconnectDB } from './db'
import { UserModel } from './models/User'
import { MessageModel, IMessage } from './models/Message'
import { GroupModel } from './models/Group'
import { verifyMailConnection } from './services/mail'
import { verifyToken, JwtPayload } from './services/jwt'
import { requireAuth } from './middleware/requireAuth'
import authRouter from './routes/auth'
import userRouter from './routes/user'
import groupRouter from './routes/group'
import path from 'path'

declare module 'socket.io' {
  interface Socket {
    sessionUsername?: string
  }
}

interface ClientMessage {
  id: string
  content: string
  date: string
  author: string
  to: string
  isGroup?: boolean
  deliveredAt: string | null
  seenAt: string | null
  replyTo?: string | null
  isEdited?: boolean
  isDeletedEveryone?: boolean
  deletedFor?: string[]
  selfDestructTime?: number
}

function toClientMessage(m: IMessage & { _id?: unknown }): ClientMessage {
  return {
    id: String((m as { _id?: unknown })._id),
    content: m.isDeletedEveryone ? 'This message was deleted' : m.content,
    date: m.date,
    author: m.author,
    to: m.to,
    isGroup: m.isGroup,
    deliveredAt: m.deliveredAt ? new Date(m.deliveredAt).toISOString() : null,
    seenAt: m.seenAt ? new Date(m.seenAt).toISOString() : null,
    replyTo: m.replyTo ? String(m.replyTo) : null,
    isEdited: m.isEdited,
    isDeletedEveryone: m.isDeletedEveryone,
    deletedFor: m.deletedFor,
    selfDestructTime: m.selfDestructTime,
  }
}

const app: Express = express()

const allowedOrigins = CLIENT_HOST.split(',').map((s) => s.trim()).filter(Boolean)

const corsOriginCheck = (
  origin: string | undefined,
  cb: (err: Error | null, allow?: boolean) => void
) => {
  if (!origin) return cb(null, true)
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return cb(null, true)
  if (allowedOrigins.includes(origin)) return cb(null, true)
  return cb(new Error(`CORS blocked origin: ${origin}`))
}

const server: http.Server = http.createServer(app)
const io = new SocketIOServer(server, {
  cors: {
    origin: corsOriginCheck,
    credentials: true,
  },
})

app.use(cors({ origin: corsOriginCheck, credentials: true }))
app.use(express.json())

app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')))

app.use('/api/auth', authRouter)
app.use('/api/users', userRouter)
app.use('/api/groups', groupRouter)

let activeUserSessions: Session[] = []

function isUserOnline(username: string): boolean {
  return activeUserSessions.some((s) => s.username === username)
}

app.get(
  '/api/conversations/:other/messages',
  requireAuth,
  async (req: Request, response: Response) => {
    try {
      const other = req.params.other
      const me = req.user!.username
      if (!other) return response.status(400).send({ error: 'other is required' })

      let isGroup = false
      try {
        isGroup = await GroupModel.exists({ _id: other }) !== null
      } catch (e) {
        isGroup = false
      }

      let messages;
      if (isGroup) {
        messages = await MessageModel.find({
          to: other,
          isGroup: true,
          deletedFor: { $ne: me }
        })
          .sort({ createdAt: 1 })
          .lean()
      } else {
        messages = await MessageModel.find({
          $or: [
            { author: me, to: other },
            { author: other, to: me },
          ],
          deletedFor: { $ne: me }
        })
          .sort({ createdAt: 1 })
          .lean()
      }

      response.send({ messages: messages.map((m) => toClientMessage(m as IMessage)) })
    } catch (err) {
      console.error('GET /api/conversations/:other/messages failed:', err)
      response.status(500).send({ error: 'Failed to load messages' })
    }
  }
)

app.get('/api/users', requireAuth, async (_req: Request, response: Response) => {
  try {
    const users = await UserModel.find({}, { email: 1, username: 1, avatarUrl: 1, displayName: 1, bio: 1, statusMessage: 1, lastSeen: 1, _id: 0 })
      .sort({ username: 1 })
      .lean<User[]>()
    response.send({ users })
  } catch (err) {
    console.error('GET /api/users failed:', err)
    response.status(500).send({ error: 'Failed to load users' })
  }
})

// ============================================================================
// Socket.io handshake — every connection must present a valid JWT
// ============================================================================

io.use((socket, next) => {
  const token =
    (socket.handshake.auth?.token as string | undefined) ||
    (socket.handshake.headers.authorization as string | undefined)?.replace(/^Bearer\s+/i, '')
  if (!token) return next(new Error('Unauthorized'))
  const payload = verifyToken(token)
  if (!payload) return next(new Error('Invalid or expired token'))
  ;(socket.data as { user?: JwtPayload }).user = payload
  next()
})

io.on('connection', async (socket) => {
  const user = (socket.data as { user?: JwtPayload }).user
  if (!user) {
    socket.disconnect()
    return
  }
  const { id } = socket
  console.log(`socket connected: ${user.username}`)

  try {
    const existing = await UserModel.findOne({ username: user.username, isVerified: true }).lean()
    if (!existing) {
      socket.emit('auth error', 'Account no longer valid')
      socket.disconnect()
      return
    }
  } catch (err) {
    console.error('connection check failed:', err)
    socket.disconnect()
    return
  }

  socket.sessionUsername = user.username
  socket.join(`user:${user.username}`)
  activeUserSessions.push({ session: id, username: user.username })

  io.emit('users online', getUniqueUsersOnlineByUsername(activeUserSessions))

  // Catch up: mark any pending messages addressed to this user as delivered,
  // and notify the senders.
  try {
    const undelivered = await MessageModel.find({ to: user.username, deliveredAt: null }).lean()
    if (undelivered.length > 0) {
      const now = new Date()
      const ids = undelivered.map((m) => m._id)
      await MessageModel.updateMany({ _id: { $in: ids } }, { $set: { deliveredAt: now } })
      const bySender = new Map<string, string[]>()
      for (const m of undelivered) {
        const sender = m.author
        if (!bySender.has(sender)) bySender.set(sender, [])
        bySender.get(sender)!.push(String(m._id))
      }
      for (const [sender, messageIds] of bySender) {
        io.to(`user:${sender}`).emit('messages delivered', {
          to: user.username,
          messageIds,
          deliveredAt: now.toISOString(),
        })
      }
    }
  } catch (err) {
    console.error('catch-up delivery failed:', err)
  }

  socket.on(
    'send dm',
    async (payload: { to: string; content: string; date: string; replyTo?: string; isForwarded?: boolean; selfDestructTime?: number }) => {
      const author = socket.sessionUsername
      if (!author) {
        socket.emit('message error', 'Not logged in')
        return
      }
      const { to, content, date, replyTo, isForwarded, selfDestructTime } = payload || ({} as typeof payload)
      if (!to || typeof to !== 'string') return
      if (!content || typeof content !== 'string') return
      if (!date || typeof date !== 'string') return

      console.log(`dm: ${author} -> ${to}: ${content}`)

      try {
        const deliveredAt = isUserOnline(to) ? new Date() : null
        const created = await MessageModel.create({
          author,
          to,
          content,
          date,
          deliveredAt,
          replyTo,
          isForwarded,
          selfDestructTime,
        })
        const message = toClientMessage(created.toObject())
        io.to(`user:${author}`).to(`user:${to}`).emit('receive dm', message)

        if (selfDestructTime) {
          setTimeout(async () => {
            await MessageModel.findByIdAndDelete(created._id)
            io.to(`user:${author}`).to(`user:${to}`).emit('message deleted everyone', String(created._id))
          }, selfDestructTime * 1000)
        }
      } catch (err) {
        console.error('send dm failed:', err)
        socket.emit('message error', 'Failed to save message')
      }
    }
  )

  socket.on('join group', (groupId: string) => {
    socket.join(`group:${groupId}`)
    console.log(`User ${socket.sessionUsername} joined group ${groupId}`)
  })

  socket.on(
    'send group message',
    async (payload: { groupId: string; content: string; date: string; replyTo?: string; isForwarded?: boolean }) => {
      const author = socket.sessionUsername
      if (!author) {
        socket.emit('message error', 'Not logged in')
        return
      }
      const { groupId, content, date, replyTo, isForwarded } = payload || ({} as typeof payload)
      if (!groupId || typeof groupId !== 'string') return
      if (!content || typeof content !== 'string') return
      if (!date || typeof date !== 'string') return

      console.log(`group msg: ${author} -> ${groupId}: ${content}`)

      try {
        const created = await MessageModel.create({
          author,
          to: groupId,
          isGroup: true,
          content,
          date,
          replyTo,
          isForwarded,
        })
        const message = toClientMessage(created.toObject())
        io.to(`group:${groupId}`).emit('receive group message', message)
      } catch (err) {
        console.error('send group message failed:', err)
        socket.emit('message error', 'Failed to save message')
      }
    }
  )

  socket.on('mark seen', async (partner: string) => {
    const me = socket.sessionUsername
    if (!me || !partner || typeof partner !== 'string') return
    try {
      const now = new Date()
      await MessageModel.updateMany(
        { to: me, author: partner, deliveredAt: null },
        { $set: { deliveredAt: now } }
      )
      const seenResult = await MessageModel.updateMany(
        { to: me, author: partner, seenAt: null },
        { $set: { seenAt: now } }
      )
      if (seenResult.modifiedCount > 0) {
        io.to(`user:${partner}`).emit('messages seen', {
          by: me,
          at: now.toISOString(),
        })
      }
    } catch (err) {
      console.error('mark seen failed:', err)
    }
  })

  socket.on('typing dm', (to: string) => {
    const author = socket.sessionUsername
    if (!author || !to) return
    io.to(`user:${to}`).emit('user starts typing dm', author)
  })

  socket.on('stopped typing dm', (to: string) => {
    const author = socket.sessionUsername
    if (!author || !to) return
    io.to(`user:${to}`).emit('user stopped typing dm', author)
  })

  socket.on('delete message everyone', async (messageId: string) => {
    const me = socket.sessionUsername
    if (!me || !messageId) return
    try {
      const msg = await MessageModel.findById(messageId)
      if (!msg) return
      if (msg.author !== me) return // Only author can delete for everyone
      
      msg.isDeletedEveryone = true
      await msg.save()
      
      io.to(`user:${msg.author}`).to(`user:${msg.to}`).emit('message deleted everyone', messageId)
    } catch (err) {
      console.error('delete message everyone failed:', err)
    }
  })

  socket.on('delete message me', async (messageId: string) => {
    const me = socket.sessionUsername
    if (!me || !messageId) return
    try {
      const msg = await MessageModel.findById(messageId)
      if (!msg) return
      
      if (!msg.deletedFor) msg.deletedFor = []
      if (!msg.deletedFor.includes(me)) {
        msg.deletedFor.push(me)
        await msg.save()
      }
      
      socket.emit('message deleted me', messageId)
    } catch (err) {
      console.error('delete message me failed:', err)
    }
  })

  socket.on('edit message', async (payload: { messageId: string; content: string }) => {
    const me = socket.sessionUsername
    if (!me || !payload) return
    const { messageId, content } = payload
    if (!messageId || !content) return
    
    try {
      const msg = await MessageModel.findById(messageId)
      if (!msg) return
      if (msg.author !== me) return // Only author can edit
      
      msg.content = content
      msg.isEdited = true
      await msg.save()
      
      io.to(`user:${msg.author}`).to(`user:${msg.to}`).emit('message edited', {
        messageId,
        content,
        isEdited: true
      })
    } catch (err) {
      console.error('edit message failed:', err)
    }
  })

  socket.on('disconnect', async () => {
    console.log(`socket disconnected: ${socket.sessionUsername}`)
    const username = socket.sessionUsername
    activeUserSessions = activeUserSessions.filter(
      (s) => !(s.username === username && s.session === id)
    )
    io.emit('users online', getUniqueUsersOnlineByUsername(activeUserSessions))

    // Update last seen if no more active sessions for this user
    if (username && !isUserOnline(username)) {
      try {
        const now = new Date()
        await UserModel.updateOne({ username }, { $set: { lastSeen: now } })
        io.emit('user last seen', { username, lastSeen: now.toISOString() })
      } catch (err) {
        console.error('Failed to update lastSeen on disconnect:', err)
      }
    }
  })
})

app.set('port', PORT)

async function start(): Promise<void> {
  try {
    await connectDB()
    try {
      await verifyMailConnection()
    } catch (mailErr) {
      console.warn('SMTP verification failed (emails will fail at send time):', mailErr)
    }
    server.listen(PORT, () => {
      console.log(`listening on *:${PORT}`)
    })
  } catch (err) {
    console.error('Failed to start server:', err)
    process.exit(1)
  }
}

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`)
  io.close()
  server.close()
  await disconnectDB()
  process.exit(0)
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

start()
