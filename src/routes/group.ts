import { Router } from 'express'
import { GroupModel } from '../models/Group'

const router = Router()

// Create a group
router.post('/', async (req, res) => {
  try {
    const { name, description, avatarUrl, members, creator } = req.body
    
    // Ensure creator is in members
    const allMembers = Array.from(new Set([...members, creator]))

    const group = new GroupModel({
      name,
      description,
      avatarUrl,
      creator,
      admins: [creator],
      members: allMembers,
    })

    await group.save()
    res.status(201).json({ success: true, group })
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Get groups for a user
router.get('/user/:username', async (req, res) => {
  try {
    const { username } = req.params
    const groups = await GroupModel.find({ members: username })
    res.json({ success: true, groups })
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Update group info
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { name, description, avatarUrl } = req.body
    
    const group = await GroupModel.findByIdAndUpdate(
      id,
      { name, description, avatarUrl },
      { new: true }
    )

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' })
    }

    res.json({ success: true, group })
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Add members to group
router.post('/:id/members', async (req, res) => {
  try {
    const { id } = req.params
    const { usernames } = req.body // array of usernames
    
    const group = await GroupModel.findById(id)
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' })
    }

    // Add unique members
    const updatedMembers = Array.from(new Set([...group.members, ...usernames]))
    group.members = updatedMembers
    
    await group.save()
    res.json({ success: true, group })
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Remove member from group
router.delete('/:id/members/:username', async (req, res) => {
  try {
    const { id, username } = req.params
    
    const group = await GroupModel.findById(id)
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' })
    }

    if (group.creator === username) {
      return res.status(400).json({ success: false, message: 'Cannot remove the creator' })
    }

    group.members = group.members.filter(m => m !== username)
    group.admins = group.admins.filter(a => a !== username)
    
    await group.save()
    res.json({ success: true, group })
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message })
  }
})

export default router
