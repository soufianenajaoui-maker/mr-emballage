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
import { sendResetMail } from '../services/mail.js';
import { audit } from '../services/audit.js';

const COOKIE = 'rt';
const DAYS = 30;
const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const cookieOpts = () => ({ httpOnly: true, secure: config.isProd, sameSite: 'strict' as const, path: '/api/auth' });
const publicUser = (u: any) => ({ id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role });

async function issue(res: Response, user: any) {
  const refresh = crypto.randomBytes(48).toString('hex');
  await Session.create({ user: user._id, tokenHash: hash(refresh), expiresAt: new Date(Date.now() + DAYS * 864e5) });
  res.cookie(COOKIE, refresh, { ...cookieOpts(), maxAge: DAYS * 864e5 });
  const accessToken = jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: '15m' });
  res.json({ accessToken, user: publicUser(user) });
}

export const authRouter = Router();

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
const LOCKED = 'Trop de tentatives, réessayez dans 15 minutes';

/** An email address or a phone number, as typed on the login screen. */
const lookup = (identifier: string) => (identifier.includes('@')
  ? { email: identifier.trim().toLowerCase() }
  : { phone: normalizePhone(identifier) ?? 'invalid' });

// Also applies to unknown identifiers, so a lock does not reveal whether an account exists.
const limiter = rateLimit({
  windowMs: LOCK_MINUTES * 60_000, limit: LOCK_AFTER, skipSuccessfulRequests: true,
  keyGenerator: (req) => Object.values(lookup(String(req.body?.identifier ?? '')))[0],
  message: { error: LOCKED },
});

authRouter.post('/login', limiter, h(async (req, res) => {
  const { identifier, password } = z.object({ identifier: z.string().max(120), password: z.string().max(200) }).parse(req.body);
  const user = await User.findOne({ ...lookup(identifier), active: true }).select('+passwordHash +failedLogins +lockUntil');
  if (user?.lockUntil && user.lockUntil > new Date()) throw new HttpError(429, LOCKED);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    // The lock is stored on the account, so it survives restarts and covers email and phone alike.
    if (user) {
      const after = await User.findByIdAndUpdate(user._id, { $inc: { failedLogins: 1 } }, { returnDocument: 'after' }).select('+failedLogins');
      if (after!.failedLogins >= LOCK_AFTER) {
        await User.updateOne({ _id: user._id }, { failedLogins: 0, lockUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) });
      }
    }
    throw new HttpError(401, 'Identifiant ou mot de passe incorrect');
  }
  user.failedLogins = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  await issue(res, user);
}));

const resetLimiter = rateLimit({
  windowMs: 3600_000, limit: 3,
  keyGenerator: (req) => String(req.body?.email ?? '').toLowerCase(),
  message: { error: 'Trop de demandes, réessayez plus tard' },
});

authRouter.post('/forgot', resetLimiter, h(async (req, res) => {
  const { email } = z.object({ email: z.string().email() }).parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase(), active: true });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { resetHash: hash(token), resetExpires: new Date(Date.now() + 30 * 60_000) });
    // Not awaited: the response time must not tell whether the address exists.
    sendResetMail(user.email!, `${config.webOrigin}/admin/reset?token=${token}`).catch((e) => console.error('Reset email failed:', e.message));
  }
  res.json({ ok: true });
}));

authRouter.post('/reset', h(async (req, res) => {
  const { token, password } = z.object({ token: z.string().length(64), password: z.string().min(8, '8 caractères minimum').max(72) }).parse(req.body);
  const user = await User.findOneAndUpdate(
    { resetHash: hash(token), resetExpires: { $gt: new Date() }, active: true },
    { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, $unset: { resetHash: 1, resetExpires: 1, lockUntil: 1 } },
  );
  if (!user) throw new HttpError(400, 'Lien invalide ou expiré');
  await Session.deleteMany({ user: user._id });
  await audit(user.id, 'user.password_reset', user.id, { name: user.name });
  res.json({ ok: true });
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
