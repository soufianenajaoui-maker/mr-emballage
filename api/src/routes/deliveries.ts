import { Router } from 'express';
import { z } from 'zod';
import { Order, Settlement, User } from '../models.js';
import { auth, h } from '../http.js';
import { money } from '../domain/pricing.js';
import { dayKey } from '../domain/stats.js';
import { dispatch, report, settle, unsettled } from '../services/delivery.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/);

/** Office side: who carries what, and who owes what. */
export const deliveriesRouter = Router();
deliveriesRouter.use(auth('admin'));

deliveriesRouter.get('/', h(async (_req, res) => {
  const fields = 'number status customer total paymentMethod courier delivery';
  const [couriers, ready, out, owed, settlements] = await Promise.all([
    User.find({ role: 'livreur' }).sort({ name: 1 }),
    Order.find({ status: { $in: ['CONFIRME', 'PREPARE'] } }).select(fields).sort({ createdAt: 1 }).limit(300),
    Order.find({ status: 'EXPEDIE', courier: { $ne: null } }).select(fields).sort({ createdAt: 1 }).limit(500),
    Order.find(unsettled()).select('courier collected'),
    Settlement.find().sort({ createdAt: -1 }).limit(15).populate('courier', 'name'),
  ]);
  res.json({
    couriers: couriers.map((c) => {
      const mine = owed.filter((o) => String(o.courier) === c.id);
      return { _id: c.id, name: c.name, active: c.active, cash: money(mine.reduce((s, o) => s + o.collected!, 0)), cashOrders: mine.length };
    }),
    ready,
    out,
    settlements,
  });
}));

deliveriesRouter.post('/dispatch', h(async (req, res) => {
  const { orderIds, courierId } = z.object({ orderIds: z.array(objectId).min(1).max(100), courierId: objectId }).parse(req.body);
  await dispatch(orderIds, courierId, req.user._id);
  res.json({ ok: true });
}));

deliveriesRouter.post('/settle', h(async (req, res) => {
  const { courierId, expected } = z.object({ courierId: objectId, expected: z.number().positive() }).parse(req.body);
  await settle(courierId, expected, req.user._id);
  res.json({ ok: true });
}));

/** Courier side: only their own parcels, without purchase costs or other internal data. */
export const courierRouter = Router();
courierRouter.use(auth('livreur'));

courierRouter.get('/', h(async (req, res) => {
  const me = req.user._id;
  const since = new Date(Date.now() - 36 * 3600_000);
  const [out, done, owed] = await Promise.all([
    Order.find({ courier: me, status: 'EXPEDIE' }).sort({ 'customer.address': 1 }),
    Order.find({ courier: me, status: 'LIVRE', 'history.at': { $gte: since } }),
    Order.find(unsettled(me)).select('collected'),
  ]);
  const today = dayKey(new Date());
  const view = (o: any) => ({
    _id: o.id, number: o.number, customer: o.customer, total: o.total, paymentMethod: o.paymentMethod, collected: o.collected,
    items: o.items.map((i: any) => ({ label: i.label, qty: i.qty })),
    notes: o.notes.map((n: any) => n.text),
    delivery: o.delivery,
  });
  const later = (o: any) => o.delivery?.result === 'postponed' && o.delivery.date && dayKey(o.delivery.date) > today;
  const refused = (o: any) => o.delivery?.result === 'refused';
  res.json({
    today: out.filter((o) => !later(o) && !refused(o)).map(view),
    later: out.filter(later).map(view),
    refused: out.filter(refused).map(view),
    delivered: done.filter((o) => o.history.some((x) => x.status === 'LIVRE' && dayKey(x.at!) === today)).map(view),
    cash: money(owed.reduce((s, o) => s + o.collected!, 0)),
  });
}));

courierRouter.post('/:id', h(async (req, res) => {
  const body = z.object({
    result: z.enum(['delivered', 'no_answer', 'postponed', 'refused']),
    amount: z.number().min(0).max(1_000_000).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    note: z.string().trim().max(300).optional(),
  }).parse(req.body);
  await report(objectId.parse(req.params.id), req.user._id, body);
  res.json({ ok: true });
}));
