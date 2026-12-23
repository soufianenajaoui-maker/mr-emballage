import http from 'node:http';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { createApp } from './app.js';
import { initRealtime } from './services/realtime.js';
import { User } from './models.js';
import { normalizePhone } from './domain/phone.js';

/** Creates the first admin from environment variables when the database has no user. */
async function seedAdmin() {
  if (await User.exists({})) return;
  const phone = normalizePhone(process.env.ADMIN_PHONE ?? '');
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!phone || password.length < 8) {
    console.warn('No user yet: set ADMIN_PHONE and ADMIN_PASSWORD (8+ characters) to create the admin.');
    return;
  }
  await User.create({
    name: process.env.ADMIN_NAME ?? 'Admin', phone, role: 'admin',
    passwordHash: await bcrypt.hash(password, 12),
  });
  console.log('Admin account created.');
}

void config.jwtSecret; // fail fast on a missing or weak secret
await mongoose.connect(config.mongoUri);
await seedAdmin();
const server = http.createServer(createApp());
initRealtime(server);
server.listen(config.port, () => console.log(`API listening on :${config.port}`));
