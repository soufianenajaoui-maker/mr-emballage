import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { Order, User, SOURCES } from '../models.js';
import { auth, h, HttpError, type AuthUser } from '../http.js';
import { CONFIRMATION, STATUSES, allowedTargets, type Status } from '../domain/orderStatus.js';
import { orderTotal } from '../domain/pricing.js';
import { callQueue } from '../domain/queue.js';
import { normalizePhone } from '../domain/phone.js';
import { createOrder, changeStatus, buildItems, distributeUnassigned } from '../services/orders.js';
import { notify } from '../services/realtime.js';
import { audit } from '../services/audit.js';
import { saveFile, sendFile, sniff } from '../services/files.js';

const item = z.object({
  variantId: z.string().length(24),
  qty: z.number().int().min(1),
  unitPrice: z.number().min(0).optional(),
});
const customer = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().min(9),
  city: z.string().trim().default(''),
  address: z.string().trim().default(''),
});

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const upload10 = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

export const ordersRouter = Router();
ordersRouter.use(auth('admin', 'agent'));

/** Agents only see their own orders still awaiting confirmation. */
const scope = (u: AuthUser) => (u.role === 'agent' ? { assignedTo: u._id, status: { $in: CONFIRMATION } } : {});

/** Strips purchase costs for non-admins and adds the actions this user may perform. */
function view(order: any, u: AuthUser) {
  const o = order.toObject();
  if (u.role !== 'admin') for (const i of o.items) delete i.unitCost;
  return { ...o, actions: allowedTargets(o.status, u.role) };
}

async function findVisible(id: string, u: AuthUser) {
  const o = await Order.findOne({ $and: [{ _id: id }, scope(u)] });
  if (!o) throw new HttpError(404, 'Commande introuvable');
  return o;
}

ordersRouter.get('/', h(async (req, res) => {
  const q = z.object({
    status: z.enum(STATUSES).optional(),
    search: z.string().trim().max(60).optional(),
    source: z.enum(SOURCES).optional(),
    city: z.string().trim().max(60).optional(),
    agent: z.string().length(24).optional(),
    courier: z.string().length(24).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
  }).parse(req.query);
  const filters: object[] = [scope(req.user)];
  if (q.status) filters.push({ status: q.status });
  if (q.source) filters.push({ source: q.source });
  if (q.city) filters.push({ 'customer.city': new RegExp(escape(q.city), 'i') });
  if (q.agent) filters.push({ assignedTo: q.agent });
  if (q.courier) filters.push({ courier: q.courier });
  // Dates are calendar days in Morocco (UTC+1); `to` is inclusive.
  if (q.from) filters.push({ createdAt: { $gte: new Date(q.from.getTime() - 3600_000) } });
  if (q.to) filters.push({ createdAt: { $lt: new Date(q.to.getTime() + 23 * 3600_000) } });
  if (q.search) {
    const rx = new RegExp(escape(q.search), 'i');
    const phone = normalizePhone(q.search);
    filters.push({ $or: [{ number: rx }, { 'customer.name': rx }, { 'customer.phone': phone ?? rx }, { 'customer.city': rx }] });
  }
  const limit = 30;
  const [list, total, counts] = await Promise.all([
    Order.find({ $and: filters }).sort({ createdAt: -1 }).skip((q.page - 1) * limit).limit(limit)
      .populate('assignedTo', 'name'),
    Order.countDocuments({ $and: filters }),
    Order.aggregate([
      // aggregate() does not cast ids, unlike find()
      { $match: req.user.role === 'agent' ? { ...scope(req.user), assignedTo: new mongoose.Types.ObjectId(req.user._id) } : {} },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
  ]);
  res.json({
    orders: list.map((o) => view(o, req.user)),
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
  });
}));

const HEADERS = ['nom', 'telephone', 'ville', 'adresse', 'sku', 'quantite', 'prix', 'livraison', 'note'];

ordersRouter.get('/import/template', auth('admin'), h(async (_req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Commandes');
  ws.addRow(HEADERS);
  ws.getColumn(2).numFmt = '@';
  ws.columns.forEach((c) => { c.width = 18; });
  res.attachment('modele-commandes.xlsx');
  await wb.xlsx.write(res);
  res.end();
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

ordersRouter.post('/import', auth('admin'), upload.single('file'), h(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Fichier manquant');
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(req.file.buffer as any); }
  catch { throw new HttpError(400, 'Fichier Excel (.xlsx) illisible'); }
  const ws = wb.worksheets[0];
  if (!ws || ws.rowCount > 1001) throw new HttpError(400, 'Fichier vide ou de plus de 1000 lignes');

  const cols = new Map<string, number>();
  ws.getRow(1).eachCell((c, n) => cols.set(c.text.trim().toLowerCase(), n));
  const missing = ['nom', 'telephone', 'sku', 'quantite'].filter((k) => !cols.has(k));
  if (missing.length) throw new HttpError(400, `Colonnes manquantes : ${missing.join(', ')}`);

  let created = 0;
  const errors: { row: number; error: string }[] = [];
  for (let n = 2; n <= ws.rowCount; n++) {
    const row = ws.getRow(n);
    if (!row.hasValues) continue;
    const get = (k: string) => (cols.has(k) ? row.getCell(cols.get(k)!).text.trim() : '');
    const num = (k: string) => (get(k) === '' ? undefined : Number(get(k).replace(',', '.')));
    try {
      const qty = num('quantite');
      if (!qty || !Number.isInteger(qty) || qty < 1) throw new HttpError(400, 'Quantité invalide');
      const price = num('prix');
      const fee = num('livraison');
      if ([price, fee].some((x) => x !== undefined && !(x >= 0))) throw new HttpError(400, 'Montant invalide');
      if (!get('nom')) throw new HttpError(400, 'Nom manquant');
      await createOrder({
        source: 'excel',
        customer: { name: get('nom'), phone: get('telephone'), city: get('ville'), address: get('adresse') },
        items: [{ sku: get('sku'), qty, unitPrice: price }],
        shippingFee: fee,
        note: get('note'),
      }, req.user._id);
      created++;
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      errors.push({ row: n, error: e.message });
    }
  }
  await audit(req.user._id, 'order.import', req.file.originalname, { created, errors: errors.length });
  res.json({ created, errors });
}));

ordersRouter.post('/', auth('admin'), h(async (req, res) => {
  const body = z.object({
    source: z.enum(SOURCES).default('manuel'),
    customer,
    items: z.array(item).min(1),
    shippingFee: z.number().min(0).default(0),
    discount: z.number().min(0).default(0),
    paymentMethod: z.enum(['cod', 'virement']).default('cod'),
    note: z.string().trim().max(1000).optional(),
  }).parse(req.body);
  res.status(201).json(view(await createOrder(body, req.user._id), req.user));
}));

ordersRouter.post('/assign', auth('admin'), h(async (req, res) => {
  const { orderIds, agentId } = z.object({
    orderIds: z.array(z.string().length(24)).min(1).max(200), agentId: z.string().length(24),
  }).parse(req.body);
  const agent = await User.findOne({ _id: agentId, role: 'agent', active: true });
  if (!agent) throw new HttpError(400, 'Agent invalide');
  await Order.updateMany({ _id: { $in: orderIds } }, { assignedTo: agent._id, $inc: { __v: 1 } });
  await audit(req.user._id, 'order.assign', agent.id, { orderIds });
  notify('order:updated', {}, [agent._id]);
  res.json({ ok: true });
}));

// The confirmation screen: one order at a time.
ordersRouter.get('/queue', h(async (req, res) => {
  const skip = new Set(String(req.query.skip ?? '').split(','));
  await distributeUnassigned();
  const open = await Order.find(req.user.role === 'agent' ? scope(req.user) : { status: { $in: CONFIRMATION } })
    .sort({ createdAt: 1 }).limit(1000);
  const due = callQueue(open as any[]);
  const next = due.find((o) => !skip.has(o.id));
  if (!next) return res.json({ order: null, due: due.length, waiting: open.length - due.length });

  // How this customer behaved before (counts only): useful before confirming a cash-on-delivery order.
  const past = await Order.aggregate([
    { $match: { 'customer.phone': next.customer!.phone, _id: { $ne: next._id } } },
    { $group: { _id: '$status', n: { $sum: 1 } } },
  ]);
  const count = (status: string) => past.find((p) => p._id === status)?.n ?? 0;
  await next.populate([{ path: 'notes.by', select: 'name' }, { path: 'duplicateOf', select: 'number' }]);
  res.json({
    order: view(next, req.user),
    client: { orders: past.reduce((s, p) => s + p.n, 0), delivered: count('LIVRE'), returned: count('RETOURNE') },
    due: due.length,
    waiting: open.length - due.length,
  });
}));

ordersRouter.get('/:id', h(async (req, res) => {
  const o = await findVisible(req.params.id, req.user);
  await o.populate([
    { path: 'history.by', select: 'name' }, { path: 'notes.by', select: 'name' },
    { path: 'assignedTo', select: 'name' }, { path: 'courier', select: 'name' }, { path: 'duplicateOf', select: 'number' },
  ]);
  res.json(view(o, req.user));
}));

// Customer details and lines stay editable until the order is confirmed.
ordersRouter.patch('/:id', h(async (req, res) => {
  const body = z.object({
    customer,
    items: z.array(item).min(1),
    shippingFee: z.number().min(0),
    discount: z.number().min(0),
  }).partial().strict().parse(req.body);
  const o = await findVisible(req.params.id, req.user);
  if (req.user.role === 'agent') {
    if (body.discount !== undefined || body.shippingFee !== undefined || body.items?.some((i) => i.unitPrice !== undefined)) {
      throw new HttpError(403, "Seul l'admin peut modifier les prix");
    }
  }
  if (body.items && o.stockState !== 'none') throw new HttpError(409, 'Articles verrouillés après confirmation');
  if (body.customer) {
    const phone = normalizePhone(body.customer.phone);
    if (!phone) throw new HttpError(400, 'Numéro de téléphone invalide');
    o.customer = { ...body.customer, phone };
  }
  if (body.items) {
    // A line whose quantity is unchanged keeps the price already agreed.
    const agreed = new Map(o.items.map((i) => [`${i.variant}:${i.qty}`, i.unitPrice]));
    o.set('items', await buildItems(body.items.map((i) => ({ ...i, unitPrice: i.unitPrice ?? agreed.get(`${i.variantId}:${i.qty}`) }))));
  }
  if (body.shippingFee !== undefined) o.shippingFee = body.shippingFee;
  if (body.discount !== undefined) o.discount = body.discount;
  o.total = orderTotal(o.items as any, o.shippingFee, o.discount);
  await o.save();
  await audit(req.user._id, 'order.update', o.id, { number: o.number, ...body });
  notify('order:updated', { id: o.id }, [o.assignedTo]);
  res.json(view(o, req.user));
}));

ordersRouter.post('/:id/status', h(async (req, res) => {
  const body = z.object({
    status: z.enum(STATUSES),
    note: z.string().trim().max(1000).optional(),
    callbackAt: z.coerce.date().optional(),
    reason: z.string().trim().max(500).optional(),
  }).parse(req.body);
  const o = await changeStatus(req.params.id, body as { status: Status }, req.user);
  res.json(view(o, req.user));
}));

ordersRouter.post('/:id/notes', h(async (req, res) => {
  const { text } = z.object({ text: z.string().trim().min(1).max(1000) }).parse(req.body);
  const o = await findVisible(req.params.id, req.user);
  o.notes.push({ text, by: req.user._id as any, at: new Date() });
  await o.save();
  notify('order:updated', { id: o.id }, [o.assignedTo]);
  res.status(201).json({ ok: true });
}));

// Logo of the customer and BAT (proof) attached to an order.
ordersRouter.post('/:id/files', auth('admin'), upload10.single('file'), h(async (req, res) => {
  const kind = z.enum(['logo', 'bat']).parse(req.body.kind);
  const type = req.file && sniff(req.file.buffer);
  if (!type || type === 'image/webp') throw new HttpError(400, 'Formats acceptés : PNG, JPG, PDF ou AI (10 Mo)');
  const o = await findVisible(req.params.id, req.user);
  const name = req.file!.originalname.replace(/[^\w.\-]+/g, '_').slice(-80);
  o.files.push({ id: await saveFile(req.file!.buffer, name, type, kind), kind, name, at: new Date() });
  await o.save();
  await audit(req.user._id, 'order.file', o.id, { number: o.number, kind, name });
  res.status(201).json({ ok: true });
}));

ordersRouter.get('/:id/files/:fileId', auth('admin'), h(async (req, res) => {
  const o = await findVisible(req.params.id, req.user);
  const file = o.files.find((f) => String(f.id) === req.params.fileId);
  if (!file) throw new HttpError(404, 'Fichier introuvable');
  await sendFile(res, req.params.fileId, file.kind!);
}));
