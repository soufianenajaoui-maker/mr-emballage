import { Router } from 'express';
import { z } from 'zod';
import { Variant, StockMovement, AuditLog } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { money } from '../domain/pricing.js';
import { audit } from '../services/audit.js';
import { manualMovement } from '../services/stock.js';

export const stockRouter = Router();
stockRouter.use(auth('admin'));

stockRouter.get('/summary', h(async (_req, res) => {
  const list = await Variant.find({ active: true });
  res.json({
    value: money(list.reduce((s, v) => s + v.onHand * v.cost, 0)),
    low: list.filter((v) => v.onHand - v.reserved <= v.minStock).length,
  });
}));

stockRouter.post('/movements', h(async (req, res) => {
  const body = z.object({
    variantId: z.string().length(24),
    type: z.enum(['IN', 'ADJUST', 'INVENTORY']),
    qty: z.number().int(),
    reason: z.string().trim().default(''),
  }).parse(req.body);
  if (body.type === 'IN' && body.qty <= 0) throw new HttpError(400, 'Quantité invalide');
  if (body.type === 'INVENTORY' && body.qty < 0) throw new HttpError(400, 'Quantité invalide');
  if (body.type !== 'IN' && !body.reason) throw new HttpError(400, 'Le motif est obligatoire');
  const v = await manualMovement(body.variantId, body.type, body.qty, body.reason, req.user._id);
  await audit(req.user._id, `stock.${body.type.toLowerCase()}`, body.variantId, { sku: v.sku, ...body });
  res.status(201).json(v);
}));

stockRouter.get('/movements/:variantId', h(async (req, res) => {
  res.json(await StockMovement.find({ variant: req.params.variantId })
    .sort({ createdAt: -1 }).limit(100).populate('by', 'name').populate('order', 'number'));
}));

export const auditRouter = Router();
auditRouter.get('/', auth('admin'), h(async (_req, res) => {
  res.json(await AuditLog.find().sort({ createdAt: -1 }).limit(200).populate('by', 'name'));
}));
