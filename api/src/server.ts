import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { initRealtime } from './services/realtime.js';
import { User } from './models.js';
import { seedCategories } from './services/seed.js';

void config.jwtSecret; // fail fast on a missing or weak secret
await mongoose.connect(config.mongoUri);
await seedCategories();
if (!process.env.DEMO && !await User.exists({ role: 'admin' })) console.warn('No admin yet: run `npm run create-admin`.');
const server = http.createServer(createApp());
initRealtime(server);
server.listen(config.port, () => console.log(`API listening on :${config.port}`));
