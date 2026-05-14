"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUniqueUsersOnlineByUsername = getUniqueUsersOnlineByUsername;
// Helpers
function getUniqueUsersOnlineByUsername(activeUserSessions) {
    return [...new Set(activeUserSessions.map((userSession) => userSession.username))];
}
