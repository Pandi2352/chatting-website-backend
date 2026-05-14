"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http = __importStar(require("http"));
const socketio = __importStar(require("socket.io"));
const cors_1 = __importDefault(require("cors"));
const utilities_1 = require("./utilities");
const config_1 = require("./config");
const db_1 = require("./db");
const User_1 = require("./models/User");
const Message_1 = require("./models/Message");
const app = (0, express_1.default)();
const server = http.createServer(app);
const io = new socketio.Server(server, {
    cors: {
        origin: config_1.CLIENT_HOST,
        credentials: true,
    },
});
app.use((0, cors_1.default)());
app.use(express_1.default.json());
let activeUserSessions = [];
app.get('/api/messages', async (_req, response) => {
    try {
        const messages = await Message_1.MessageModel.find({})
            .sort({ createdAt: 1 })
            .lean();
        response.send({ messages });
    }
    catch (err) {
        console.error('GET /api/messages failed:', err);
        response.status(500).send({ error: 'Failed to load messages' });
    }
});
app.get('/api/users', async (_req, response) => {
    try {
        const users = await User_1.UserModel.find({}, { email: 1, username: 1, _id: 0 })
            .sort({ username: 1 })
            .lean();
        response.send({ users });
    }
    catch (err) {
        console.error('GET /api/users failed:', err);
        response.status(500).send({ error: 'Failed to load users' });
    }
});
io.on('connection', (socket) => {
    const { id } = socket.client;
    console.log(`new client session: ${id}`);
    socket.on('new login', async (user) => {
        console.log(`user connected: ${user.username}`);
        try {
            const existing = await User_1.UserModel.findOne({ username: user.username }).lean();
            if (!existing) {
                const created = await User_1.UserModel.create({
                    email: user.email,
                    username: user.username,
                });
                const newUser = { email: created.email, username: created.username };
                io.emit('new user added', newUser);
            }
            socket.sessionUsername = user.username;
            activeUserSessions.push({ session: id, username: user.username });
            io.emit('users online', (0, utilities_1.getUniqueUsersOnlineByUsername)(activeUserSessions));
        }
        catch (err) {
            console.error('new login failed:', err);
            socket.emit('login error', 'Failed to register user');
        }
    });
    socket.on('send message', async (message) => {
        console.log(`message: ${message.author}: ${message.content}`);
        try {
            await Message_1.MessageModel.create({
                content: message.content,
                author: message.author,
                date: message.date,
            });
            io.emit('receive message', message);
        }
        catch (err) {
            console.error('send message failed:', err);
            socket.emit('message error', 'Failed to save message');
        }
    });
    socket.on('typing...', (username) => {
        io.emit('user starts typing...', username);
    });
    socket.on('stopped typing...', (username) => {
        io.emit('user stopped typing...', username);
    });
    socket.on('disconnect', () => {
        console.log(`user disconnected: ${socket.sessionUsername}`);
        activeUserSessions = activeUserSessions.filter((s) => !(s.username === socket.sessionUsername && s.session === id));
        io.emit('users online', (0, utilities_1.getUniqueUsersOnlineByUsername)(activeUserSessions));
    });
});
app.set('port', config_1.PORT);
async function start() {
    try {
        await (0, db_1.connectDB)();
        server.listen(config_1.PORT, () => {
            console.log(`listening on *:${config_1.PORT}`);
        });
    }
    catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
}
async function shutdown(signal) {
    console.log(`${signal} received, shutting down...`);
    io.close();
    server.close();
    await (0, db_1.disconnectDB)();
    process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
start();
