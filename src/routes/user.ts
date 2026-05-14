import { Router, Request, Response } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { requireAuth } from '../middleware/requireAuth'
import { UserModel, toPublicUser } from '../models/User'

const router = Router()

const uploadDir = path.join(process.cwd(), 'uploads', 'avatars')
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir)
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
    cb(null, req.user!.username + '-' + uniqueSuffix + path.extname(file.originalname))
  },
})

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('Not an image! Please upload an image.'))
    }
  },
})

router.post('/avatar', requireAuth, upload.single('avatar'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).send({ error: 'No file uploaded' })
    }

    const username = req.user!.username
    const avatarUrl = `/uploads/avatars/${req.file.filename}`

    const user = await UserModel.findOneAndUpdate(
      { username },
      { avatarUrl },
      { new: true }
    )

    if (!user) {
      return res.status(404).send({ error: 'User not found' })
    }

    return res.status(200).send({
      message: 'Avatar uploaded successfully',
      user: toPublicUser(user.toObject()),
    })
  } catch (err) {
    console.error('POST /api/users/avatar failed:', err)
    return res.status(500).send({ error: 'Failed to upload avatar' })
  }
})

router.put('/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const { displayName, bio, statusMessage, avatarUrl } = req.body
    const username = req.user!.username

    const updateData: any = {
      displayName: displayName?.trim(),
      bio: bio?.trim(),
      statusMessage: statusMessage?.trim(),
    }

    if (avatarUrl !== undefined) {
      updateData.avatarUrl = avatarUrl
    }

    const user = await UserModel.findOneAndUpdate(
      { username },
      { $set: updateData },
      { new: true, runValidators: true }
    )

    if (!user) {
      return res.status(404).send({ error: 'User not found' })
    }

    return res.status(200).send({
      message: 'Profile updated successfully',
      user: toPublicUser(user.toObject()),
    })
  } catch (err) {
    console.error('PUT /api/users/profile failed:', err)
    return res.status(500).send({ error: 'Failed to update profile' })
  }
})

router.post('/star-message', requireAuth, async (req: Request, res: Response) => {
  try {
    const { messageId } = req.body
    const username = req.user!.username

    const user = await UserModel.findOne({ username })
    if (!user) {
      return res.status(404).send({ error: 'User not found' })
    }

    const starredMessages = user.starredMessages || []
    const index = starredMessages.indexOf(messageId)

    if (index > -1) {
      starredMessages.splice(index, 1) // Remove if already starred
    } else {
      starredMessages.push(messageId) // Add if not starred
    }

    user.starredMessages = starredMessages
    await user.save()

    return res.status(200).send({
      message: 'Star status updated',
      user: toPublicUser(user.toObject()),
    })
  } catch (err) {
    console.error('POST /api/users/star-message failed:', err)
    return res.status(500).send({ error: 'Failed to update star status' })
  }
})

export default router
