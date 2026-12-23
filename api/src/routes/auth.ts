import { Router, type Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { Session, User } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { normalizePhone } from '../domain/phone.js';

const COOKIE = 'rt';
const DAYS = 30;
const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const cookieOpts = () => ({ httpOnly: true, secure: config.isProd, sameSite: 'strict' as const, path: '/api/auth' });
const publicUser = (u: any) => ({ id: u.id, name: u.name, phone: u.phone, role: u.role });

async function issue(res: Response, user: any) {
  const refresh = crypto.randomBytes(48).toString('hex');
  await Session.create({ user: user._id, tokenHash: hash(refresh), expiresAt: new Date(Date.now() + DAYS * 864e5) });
  res.cookie(COOKIE, refresh, { ...cookieOpts(), maxAge: DAYS * 864e5 });
  const accessToken = jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: '15m' });
  res.json({ accessToken, user: publicUser(user) });
}

export const authRouter = Router();

const limiter = rateLimit({
  windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true,
  keyGenerator: (req) => normalizePhone(req.body?.phone) ?? 'invalid',
  message: { error: 'Trop de tentatives, réessayez dans 15 minutes' },
});

authRouter.post('/login', limiter, h(async (req, res) => {
  const { phone, password } = z.object({ phone: z.string(), password: z.string().max(200) }).parse(req.body);
  const user = await User.findOne({ phone: normalizePhone(phone), active: true }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Téléphone ou mot de passe incorrect');
  }
  user.lastLoginAt = new Date();
  await user.save();
  await issue(res, user);
}));

// Refresh tokens are single use: each call rotates them.
authRouter.post('/refresh', h(async (req, res) => {
  const session = await Session.findOneAndDelete({ tokenHash: hash(req.cookies?.[COOKIE] ?? '') });
  const user = session && session.expiresAt > new Date() && await User.findOne({ _id: session.user, active: true });
  if (!user) throw new HttpError(401, 'Session expirée');
  await issue(res, user);
}));

authRouter.post('/logout', h(async (req, res) => {
  await Session.deleteOne({ tokenHash: hash(req.cookies?.[COOKIE] ?? '') });
  res.clearCookie(COOKIE, cookieOpts()).json({ ok: true });
}));

authRouter.get('/me', auth(), h(async (req, res) => { res.json(publicUser(await User.findById(req.user._id))); }));
