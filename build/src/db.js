"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = connectDB;
exports.disconnectDB = disconnectDB;
const mongoose_1 = __importDefault(require("mongoose"));
const config_1 = require("./config");
async function connectDB() {
    mongoose_1.default.connection.on('error', (err) => {
        console.error('MongoDB connection error:', err);
    });
    mongoose_1.default.connection.on('disconnected', () => {
        console.warn('MongoDB disconnected');
    });
    mongoose_1.default.connection.on('reconnected', () => {
        console.log('MongoDB reconnected');
    });
    await mongoose_1.default.connect(config_1.MONGODB_URI);
    console.log(`MongoDB connected: ${config_1.MONGODB_URI}`);
}
async function disconnectDB() {
    await mongoose_1.default.disconnect();
}
