import { Schema, model, HydratedDocument } from 'mongoose'

export interface IUser {
  email: string
  username: string
  displayName?: string
  bio?: string
  statusMessage?: string
  lastSeen?: Date
  passwordHash: string
  isVerified: boolean
  avatarUrl?: string
  starredMessages?: string[]
  createdAt?: Date
  updatedAt?: Date
}

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    username: { type: String, required: true, unique: true, trim: true },
    displayName: { type: String, trim: true, maxlength: 50 },
    bio: { type: String, trim: true, maxlength: 160 },
    statusMessage: { type: String, trim: true, maxlength: 60 },
    lastSeen: { type: Date },
    passwordHash: { type: String, required: true },
    isVerified: { type: Boolean, default: false },
    avatarUrl: { type: String },
    starredMessages: { type: [String], default: [] },
  },
  { timestamps: true }
)

export type UserDoc = HydratedDocument<IUser>
export const UserModel = model<IUser>('User', userSchema)

export interface PublicUser {
  email: string
  username: string
  displayName?: string
  bio?: string
  statusMessage?: string
  avatarUrl?: string
  lastSeen?: string
  starredMessages?: string[]
}

export function toPublicUser(user: { email: string; username: string; displayName?: string; bio?: string; statusMessage?: string; avatarUrl?: string; lastSeen?: Date; starredMessages?: string[] }): PublicUser {
  return { 
    email: user.email, 
    username: user.username, 
    displayName: user.displayName,
    bio: user.bio,
    statusMessage: user.statusMessage,
    avatarUrl: user.avatarUrl,
    lastSeen: user.lastSeen ? user.lastSeen.toISOString() : undefined,
    starredMessages: user.starredMessages
  }
}
