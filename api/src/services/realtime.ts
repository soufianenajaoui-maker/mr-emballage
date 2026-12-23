import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models.js';

let io: Server | undefined;

export function initRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: config.webOrigin } });
  io.use(async (socket, next) => {
    try {
      const { sub } = jwt.verify(socket.handshake.auth.token, config.jwtSecret) as { sub: string };
      const user = await User.findOne({ _id: sub, active: true });
      if (!user) return next(new Error('unauthorized'));
      socket.join(user.role === 'admin' ? ['admin', `user:${user.id}`] : [`user:${user.id}`]);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });
  return io;
}

/** Payloads carry ids only; clients re-fetch through the API, which enforces permissions. */
export function notify(event: 'order:new' | 'order:updated' | 'stock:low' | 'quote:new', payload: object, userIds: unknown[] = []) {
  io?.to(['admin', ...userIds.filter(Boolean).map((u) => `user:${u}`)]).emit(event, payload);
}

export const disconnectUser = (userId: string) => io?.in(`user:${userId}`).disconnectSockets(true);
