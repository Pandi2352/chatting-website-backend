import { Schema, model, HydratedDocument } from 'mongoose'

export interface IGroup {
  name: string
  description?: string
  avatarUrl?: string
  creator: string // username
  admins: string[] // usernames
  members: string[] // usernames
  createdAt?: Date
  updatedAt?: Date
}

const groupSchema = new Schema<IGroup>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    avatarUrl: { type: String },
    creator: { type: String, required: true },
    admins: { type: [String], default: [] },
    members: { type: [String], default: [] },
  },
  { timestamps: true }
)

groupSchema.index({ members: 1 })
groupSchema.index({ admins: 1 })

export type GroupDoc = HydratedDocument<IGroup>
export const GroupModel = model<IGroup>('Group', groupSchema)
