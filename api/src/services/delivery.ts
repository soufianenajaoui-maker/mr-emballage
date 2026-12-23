import mongoose from 'mongoose';
import { Order, Settlement, User } from '../models.js';
import { HttpError } from '../http.js';
import { dayKey } from '../domain/stats.js';
import { money } from '../domain/pricing.js';
import { stockEffect, type Status } from '../domain/orderStatus.js';
import { moveOrderStock } from './stock.js';
import { notify } from './realtime.js';
import { audit } from './audit.js';

/** Hands confirmed orders to a courier (stock leaves), or moves parcels already out to another one. */
export async function dispatch(orderIds: string[], courierId: string, by: string) {
  const courier = await User.findOne({ _id: courierId, role: 'livreur', active: true });
  if (!courier) throw new HttpError(400, 'Livreur invalide');
  const previous = new Set<string>();
  await mongoose.connection.transaction(async (session) => {
    for (const orderId of orderIds) {
      const o = await Order.findById(orderId).session(session);
      if (!o) throw new HttpError(404, 'Commande introuvable');
      if (!['CONFIRME', 'PREPARE', 'EXPEDIE'].includes(o.status!)) throw new HttpError(409, `${o.number} n'est pas prête à être livrée`);
      if (o.courier) previous.add(String(o.courier));
      for (const to of ['PREPARE', 'EXPEDIE'] as Status[]) {
        if (o.status === 'EXPEDIE' || o.status === to) continue;
        const effect = stockEffect(o.stockState as any, to);
        if (effect.action) await moveOrderStock(effect.action, o.items as any, o._id, by, session);
        o.status = to;
        o.stockState = effect.state;
        o.history.push({ status: to, by: by as any, at: new Date() });
      }
      o.courier = courier._id;
      o.delivery = { attempts: 0 };
      o.history.push({ status: 'EXPEDIE', by: by as any, at: new Date(), note: `Livreur : ${courier.name}` });
      await o.save({ session });
    }
  });
  await audit(by, 'order.dispatch', courier.id, { orderIds, courier: courier.name });
  notify('order:updated', {}, [courier._id, ...previous]);
}

export interface Report {
  result: 'delivered' | 'no_answer' | 'postponed' | 'refused';
  amount?: number;
  date?: string;
  note?: string;
}

const LABEL = { no_answer: 'Pas de réponse', postponed: 'Reporté', refused: 'Refusé' };

/** What the courier reports at the door. A refused parcel stays out until the office receives it back. */
export async function report(orderId: string, courierId: string, input: Report) {
  const o = await Order.findOne({ _id: orderId, courier: courierId });
  if (!o) throw new HttpError(404, 'Commande introuvable');
  if (o.status !== 'EXPEDIE') throw new HttpError(409, 'Cette commande est déjà clôturée');
  const at = new Date();
  if (input.result === 'delivered') {
    o.status = 'LIVRE';
    o.collected = input.amount ?? (o.paymentMethod === 'cod' ? o.total : 0);
    o.delivery = { attempts: o.delivery?.attempts ?? 0 };
    const gap = o.paymentMethod === 'cod' && money(o.collected - o.total) !== 0 ? `Encaissé ${o.collected} DH au lieu de ${o.total} DH` : '';
    o.history.push({ status: 'LIVRE', by: courierId as any, at, note: [gap, input.note].filter(Boolean).join(' — ') });
  } else {
    if (input.result === 'postponed' && !(input.date && input.date > dayKey(at))) throw new HttpError(400, 'Choisissez un jour à venir');
    o.delivery = {
      result: input.result,
      date: input.result === 'postponed' ? new Date(`${input.date}T12:00:00Z`) : undefined,
      attempts: (o.delivery?.attempts ?? 0) + (input.result === 'no_answer' ? 1 : 0),
    };
    const note = [LABEL[input.result], input.result === 'postponed' ? `au ${input.date}` : '', input.note && `— ${input.note}`].filter(Boolean).join(' ');
    o.history.push({ status: 'EXPEDIE', by: courierId as any, at, note });
  }
  await o.save();
  notify('order:updated', { id: o.id, status: o.status }, [courierId]);
}

export const unsettled = (courierId?: string) => ({
  courier: courierId ?? { $ne: null }, collected: { $gt: 0 }, settlement: null,
});

/** Records that the office received the courier's cash; `expected` is the amount shown on screen. */
export async function settle(courierId: string, expected: number, by: string) {
  let amount = 0;
  await mongoose.connection.transaction(async (session) => {
    const orders = await Order.find(unsettled(courierId)).session(session);
    amount = money(orders.reduce((s, o) => s + o.collected!, 0));
    if (!orders.length || amount !== money(expected)) throw new HttpError(409, 'Le montant a changé, vérifiez à nouveau');
    const [settlement] = await Settlement.create([{ courier: courierId, amount, orders: orders.map((o) => o._id), by }], { session });
    await Order.updateMany({ _id: { $in: orders.map((o) => o._id) } }, { settlement: settlement._id, $inc: { __v: 1 } }, { session });
  });
  await audit(by, 'cash.settle', courierId, { amount });
  notify('order:updated', {}, [courierId]);
}
