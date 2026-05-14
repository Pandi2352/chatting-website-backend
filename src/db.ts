import mongoose from 'mongoose'

import { MONGODB_URI } from './config'

export async function connectDB(): Promise<void> {
  mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', err)
  })
  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected')
  })
  mongoose.connection.on('reconnected', () => {
    console.log('MongoDB reconnected')
  })

  await mongoose.connect(MONGODB_URI)
  console.log(`MongoDB connected: ${MONGODB_URI}`)
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect()
}
