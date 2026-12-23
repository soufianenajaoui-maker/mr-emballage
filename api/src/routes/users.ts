import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, Session, Settings, Order, ROLES, SOURCES } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { normalizePhone } from '../domain/phone.js';
import { money } from '../domain/pricing.js';
import { audit } from '../services/audit.js';
import { distributeUnassigned } from '../services/orders.js';
import { CONFIRMATION } from '../domain/orderStatus.js';
import { disconnectUser } from '../services/realtime.js';

export const usersRouter = Router();
usersRouter.use(auth('admin'));

const phone = z.string().transform((v, ctx) => {
  const n = normalizePhone(v);
  if (!n) ctx.addIssue({ code: 'custom', message: 'Numéro invalide' });
  return n ?? '';
});
const password = z.string().min(8, '8 caractères minimum').max(72);
const fields = {
  name: z.string().trim().min(2),
  phone,
  email: z.union([z.literal(''), z.string().trim().email('Email invalide')]),
  role: z.enum(ROLES),
  active: z.boolean(),
  allowedSources: z.array(z.enum(SOURCES)),
  allowedProducts: z.array(z.string().length(24)),
};

usersRouter.get('/', h(async (_req, res) => { res.json(await User.find().sort({ active: -1, name: 1 })); }));

// Confirmation performance of each agent, deliveries and cash of each courier.
usersRouter.get('/stats', h(async (_req, res) => {
  const rows = await Order.aggregate([
    { $match: { assignedTo: { $ne: null } } },
    { $group: {
      _id: '$assignedTo',
      assigned: { $sum: 1 },
      confirmed: { $sum: { $cond: [{ $in: ['CONFIRME', '$history.status'] }, 1, 0] } },
    } },
  ]);
  const couriers = await Order.aggregate([
    { $match: { courier: { $ne: null }, status: 'LIVRE' } },
    { $group: { _id: '$courier', delivered: { $sum: 1 }, cash: { $sum: '$collected' } } },
  ]);
  res.json(Object.fromEntries([
    ...rows.map((r) => [r._id, { assigned: r.assigned, confirmed: r.confirmed, rate: Math.round((r.confirmed / r.assigned) * 100) }]),
    ...couriers.map((r) => [r._id, { delivered: r.delivered, cash: money(r.cash) }]),
  ]));
}));

usersRouter.post('/', h(async (req, res) => {
  const body = z.object({ ...fields, password }).partial({ email: true, active: true, allowedSources: true, allowedProducts: true }).parse(req.body);
  const { password: pw, email, ...rest } = body;
  const user = await User.create({ ...rest, ...(email ? { email } : {}), passwordHash: await bcrypt.hash(pw!, 12) });
  await audit(req.user._id, 'user.create', user.id, { name: user.name, role: user.role });
  res.status(201).json({ id: user.id });
}));

usersRouter.patch('/:id', h(async (req, res) => {
  const { password: pw, ...body } = z.object({ ...fields, password }).partial().strict().parse(req.body);
  if (req.params.id === req.user._id && (body.active === false || (body.role && body.role !== 'admin'))) {
    throw new HttpError(400, 'Vous ne pouvez pas désactiver votre propre compte admin');
  }
  const { email, ...rest } = body;
  const update = {
    ...rest,
    // An emptied address is removed, so the unique index ignores this account.
    ...(email ? { email } : email === '' ? { $unset: { email: 1 } } : {}),
    ...(pw ? { passwordHash: await bcrypt.hash(pw, 12), failedLogins: 0, $unset: { lockUntil: 1, ...(email === '' ? { email: 1 } : {}) } } : {}),
  };
  const user = await User.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after' });
  if (!user) throw new HttpError(404, 'Compte introuvable');
  // Calls still pending for someone who no longer confirms go to the other agents.
  if (user.role !== 'agent' || !user.active) {
    await Order.updateMany({ assignedTo: user._id, status: { $in: CONFIRMATION } }, { $unset: { assignedTo: 1 }, $inc: { __v: 1 } });
    await distributeUnassigned();
  }
  if (pw || body.active === false || body.role) {
    await Session.deleteMany({ user: user._id });
    disconnectUser(user.id);
  }
  await audit(req.user._id, 'user.update', user.id, { ...body, passwordChanged: Boolean(pw) });
  res.json(user);
}));

export const settingsRouter = Router();
settingsRouter.use(auth('admin'));
settingsRouter.get('/', h(async (_req, res) => {
  const s = await Settings.findById('main');
  res.json({ autoAssign: s?.autoAssign ?? true, feeCasa: s?.feeCasa ?? null, feeOther: s?.feeOther ?? null, whatsapp: s?.whatsapp ?? '' });
}));
settingsRouter.put('/', h(async (req, res) => {
  const fee = z.number().min(0).nullable();
  const body = z.object({ autoAssign: z.boolean(), feeCasa: fee, feeOther: fee, whatsapp: z.string().trim().max(20) })
    .partial().strict().parse(req.body);
  await Settings.updateOne({ _id: 'main' }, body, { upsert: true });
  await audit(req.user._id, 'settings.update', 'main', body);
  res.json(body);
}));
