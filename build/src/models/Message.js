"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageModel = void 0;
const mongoose_1 = require("mongoose");
const messageSchema = new mongoose_1.Schema({
    content: { type: String, required: true },
    author: { type: String, required: true },
    date: { type: String, required: true },
}, { timestamps: true });
messageSchema.index({ createdAt: 1 });
exports.MessageModel = (0, mongoose_1.model)('Message', messageSchema);
