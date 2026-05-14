export interface User {
  email: string
  username: string
}

export interface Message {
  content: string
  date: string
  author: string
  to: string
}

export interface Session {
  username: string
  session: string
}
