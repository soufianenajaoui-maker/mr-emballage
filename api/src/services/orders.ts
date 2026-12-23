import mongoose from 'mongoose';
import { Order, Variant, Counter, User, Settings, SOURCES, type Id } from '../models.js';
import { unitPriceFor, orderTotal } from '../domain/pricing.js';
import { normalizePhone } from '../domain/phone.js';
import { allowedTargets, stockEffect, CONFIRMATION, DEAD, type Role, type Status } from '../domain/orderStatus.js';
import { HttpError } from '../http.js';
import { moveOrderStock, checkLowStock } from './stock.js';
import { notify } from './realtime.js';

export interface ItemInput { variantId?: string; sku?: string; qty: number; unitPrice?: number }
export interface OrderInput {
  source: (typeof SOURCES)[number];
  customer: { name: string; phone: string; city?: string; address?: string };
  items: ItemInput[];
  shippingFee?: number;
  discount?: number;
  paymentMethod?: 'cod' | 'virement';
  note?: string;
}

/** Resolves variants and prices. Lines for the same variant are merged. */
export async function buildItems(inputs: ItemInput[]) {
  const merged = new Map<string, { v: any; qty: number; unitPrice?: number }>();
  for (const i of inputs) {
    const v: any = await Variant.findOne(
      i.variantId ? { _id: i.variantId } : { sku: String(i.sku).trim().toUpperCase() },
    ).populate('product');
    if (!v) throw new HttpError(400, `Article introuvable : ${i.sku ?? i.variantId}`);
    const line = merged.get(v.id) ?? { v, qty: 0, unitPrice: i.unitPrice };
    line.qty += i.qty;
    merged.set(v.id, line);
  }
  return [...merged.values()].map(({ v, qty, unitPrice }) => ({
    variant: v._id,
    product: v.product._id,
    sku: v.sku,
    label: [v.product.name, v.size, v.material, v.color].filter(Boolean).join(' · '),
    qty,
    unitPrice: unitPrice ?? unitPriceFor(v.tiers, qty),
    unitCost: v.cost,
  }));
}

/** Round-robin: the eligible agent who was served the longest ago. */
export async function pickAgent(source: string, productIds: unknown[]) {
  const agent = await User.findOneAndUpdate(
    {
      role: 'agent', active: true,
      $and: [
        { $or: [{ allowedSources: { $size: 0 } }, { allowedSources: source }] },
        { $or: [{ allowedProducts: { $size: 0 } }, { allowedProducts: { $all: productIds } }] },
      ],
    },
    { lastAssignedAt: new Date() },
    { sort: { lastAssignedAt: 1, _id: 1 } },
  );
  return agent?._id;
}

/** Gives orders that have no agent yet (none was available) to the agents, in turn. */
export async function distributeUnassigned() {
  if ((await Settings.findById('main'))?.autoAssign === false) return;
  const waiting = await Order.find({ assignedTo: null, status: { $in: CONFIRMATION } }).sort({ createdAt: 1 }).limit(200);
  for (const o of waiting) {
    const agent = await pickAgent(o.source, o.items.map((i) => i.product));
    if (agent) await Order.updateOne({ _id: o._id, assignedTo: null }, { assignedTo: agent, $inc: { __v: 1 } });
  }
}

/** `by` is absent for orders placed by a customer on the website. */
export async function createOrder(input: OrderInput, by?: Id) {
  const phone = normalizePhone(input.customer.phone);
  if (!phone) throw new HttpError(400, 'Numéro de téléphone invalide');
  const items = await buildItems(input.items);

  const since = new Date(Date.now() - 48 * 3600_000);
  const duplicate = await Order.findOne({
    'customer.phone': phone, createdAt: { $gte: since }, status: { $nin: DEAD },
  }).sort({ createdAt: 1 });

  const settings = await Settings.findById('main');
  const assignedTo = settings?.autoAssign === false
    ? undefined
    : await pickAgent(input.source, items.map((i) => i.product));

  const counter = await Counter.findByIdAndUpdate('order', { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  const now = new Date();
  const order = await Order.create({
    number: `CMD-${String(counter!.seq).padStart(6, '0')}`,
    source: input.source,
    customer: { ...input.customer, phone },
    items,
    shippingFee: input.shippingFee ?? 0,
    discount: input.discount ?? 0,
    total: orderTotal(items, input.shippingFee, input.discount),
    paymentMethod: input.paymentMethod ?? 'cod',
    assignedTo,
    duplicateOf: duplicate?._id,
    notes: input.note ? [{ text: input.note, by, at: now }] : [],
    history: [{ status: 'NOUVEAU', by, at: now }],
  });
  notify('order:new', { id: order.id, number: order.number }, [assignedTo]);
  return order;
}

export interface Change { status: Status; note?: string; callbackAt?: Date; reason?: string }

export async function changeStatus(orderId: string, change: Change, user: { _id: Id; role: Role }) {
  await mongoose.connection.transaction(async (session) => {
    const o = await Order.findById(orderId).session(session);
    if (!o || (user.role === 'agent' && String(o.assignedTo) !== String(user._id))) {
      throw new HttpError(404, 'Commande introuvable');
    }
    const from = o.status as Status;
    const to = change.status;
    if (!allowedTargets(from, user.role).includes(to)) {
      throw new HttpError(409, `Changement impossible : ${from} → ${to}`);
    }
    if (to === 'REPORTE' && !(change.callbackAt && change.callbackAt.getTime() > Date.now())) {
      throw new HttpError(400, 'Choisissez une date de rappel future');
    }
    if (to === 'ANNULE' && !change.reason?.trim()) throw new HttpError(400, "Le motif d'annulation est obligatoire");

    const effect = stockEffect(o.stockState as any, to);
    if (effect.action) await moveOrderStock(effect.action, o.items as any, o._id, user._id, session);

    o.status = to;
    o.stockState = effect.state;
    if (to === 'PAS_DE_REPONSE') o.attempts = Math.min(3, o.attempts + 1);
    if (to === 'NOUVEAU') o.attempts = 0;
    o.callbackAt = to === 'REPORTE' ? change.callbackAt : undefined;
    o.cancelReason = to === 'ANNULE' ? change.reason!.trim() : undefined;
    o.history.push({ status: to, by: user._id as any, at: new Date(), note: change.note || change.reason });
    // A courier order marked delivered from the office still owes the cash.
    if (to === 'LIVRE' && o.courier && o.collected == null) o.collected = o.paymentMethod === 'cod' ? o.total : 0;
    if (to === 'RETOURNE' && !o.settlement) o.collected = undefined;
    await o.save({ session });
  });
  const saved = (await Order.findById(orderId))!;
  notify('order:updated', { id: saved.id, status: saved.status }, [saved.assignedTo, saved.courier]);
  if (!CONFIRMATION.includes(saved.status as Status)) await checkLowStock(saved.items.map((i) => i.variant as any));
  return saved;
}
