import { Schema, model, HydratedDocument } from 'mongoose'

export interface IMessage {
  content: string
  date: string
  author: string
  to: string
  isGroup?: boolean
  deliveredAt?: Date | null
  seenAt?: Date | null
  replyTo?: Schema.Types.ObjectId | string | null
  isEdited?: boolean
  isDeletedEveryone?: boolean
  deletedFor?: string[]
  isForwarded?: boolean
  selfDestructTime?: number
  createdAt?: Date
  updatedAt?: Date
}

const messageSchema = new Schema<IMessage>(
  {
    content: { type: String, required: true },
    author: { type: String, required: true },
    to: { type: String, required: true },
    isGroup: { type: Boolean, default: false },
    date: { type: String, required: true },
    deliveredAt: { type: Date, default: null },
    seenAt: { type: Date, default: null },
    replyTo: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    isEdited: { type: Boolean, default: false },
    isDeletedEveryone: { type: Boolean, default: false },
    deletedFor: { type: [String], default: [] },
    isForwarded: { type: Boolean, default: false },
    selfDestructTime: { type: Number, default: null },
  },
  { timestamps: true }
)

messageSchema.index({ author: 1, to: 1, createdAt: 1 })
messageSchema.index({ to: 1, author: 1, createdAt: 1 })
messageSchema.index({ to: 1, deliveredAt: 1 })

export type MessageDoc = HydratedDocument<IMessage>
export const MessageModel = model<IMessage>('Message', messageSchema)
