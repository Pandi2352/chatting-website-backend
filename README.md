# Chat App Server

This is the backend server for the Chat Application, built with Node.js, Express, TypeScript, and Socket.io.

## Features
- Real-time messaging with Socket.io
- Authentication with JWT and OTP via Email
- Group chats and Direct Messages
- Self-destructing messages
- Media sharing support

## Tech Stack
- **Runtime:** Node.js
- **Framework:** Express
- **Database:** MongoDB (Mongoose)
- **Real-time:** Socket.io
- **Language:** TypeScript

## Getting Started

### Prerequisites
- Node.js (v18+)
- MongoDB running locally or a MongoDB Atlas URI

### Installation
1. Navigate to the server directory:
   ```bash
   cd server
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in the root of the server directory and add the following variables:
   ```env
   PORT=5000
   CLIENT_HOST=http://localhost:3000
   MONGODB_URI=mongodb://localhost:27017/chat
   JWT_SECRET=your-secret-key
   
   # SMTP Config for OTP
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your-email@gmail.com
   SMTP_PASS=your-app-password
   ```

### Running Locally
- Development mode (with auto-reload):
  ```bash
  npm run dev
  ```
- Production build:
  ```bash
  npm run build
  npm start
  ```

## Deployment on Railway

This server is ready to be deployed on [Railway](https://railway.app/).

1. Connect your repository to Railway.
2. Set the **Root Directory** to `server`.
3. Add a MongoDB plugin.
4. Set the required environment variables in the Railway dashboard (especially SMTP credentials).
