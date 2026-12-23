import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { Product, Variant, StockMovement, AuditLog } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { money } from '../domain/pricing.js';
import { audit } from '../services/audit.js';
import { manualMovement } from '../services/stock.js';
import { deleteFile, saveFile, sniff } from '../services/files.js';

const image = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

const tiers = z.array(z.object({ qty: z.number().int().min(1), unitPrice: z.number().min(0) })).min(1);
const variant = z.object({
  sku: z.string().trim().min(2),
  size: z.string().trim().default(''),
  material: z.string().trim().default(''),
  color: z.string().trim().default(''),
  cost: z.number().min(0).default(0),
  minStock: z.number().int().min(0).default(0),
  tiers,
});

export const productsRouter = Router();

// Selling catalogue for order lines. Purchase costs are only sent to the admin.
productsRouter.get('/variants', auth('admin', 'agent'), h(async (req, res) => {
  const list = await Variant.find().populate('product').sort({ sku: 1 }).lean<any[]>();
  res.json(list.map(({ cost, ...v }) => ({
    ...v,
    available: v.onHand - v.reserved,
    ...(req.user.role === 'admin' ? { cost } : {}),
  })));
}));

productsRouter.use(auth('admin'));
productsRouter.get('/', h(async (_req, res) => { res.json(await Product.find().sort({ name: 1 })); }));

productsRouter.post('/', h(async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2), category: z.string().trim().min(2), variants: z.array(variant).min(1),
  }).parse(req.body);
  const skus = body.variants.map((v) => v.sku.toUpperCase());
  if (new Set(skus).size !== skus.length || await Variant.exists({ sku: { $in: skus } })) {
    throw new HttpError(409, 'SKU déjà utilisé');
  }
  const product = await Product.create({ name: body.name, category: body.category });
  await Variant.insertMany(body.variants.map((v) => ({ ...v, product: product._id })));
  await audit(req.user._id, 'product.create', product.id, { name: body.name });
  res.status(201).json(product);
}));

// What the online shop shows: name, description and visibility.
productsRouter.patch('/:id', h(async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2), category: z.string().trim().min(2),
    description: z.string().trim().max(2000), active: z.boolean(),
  }).partial().strict().parse(req.body);
  const product = await Product.findByIdAndUpdate(req.params.id, body, { returnDocument: 'after' });
  if (!product) throw new HttpError(404, 'Produit introuvable');
  await audit(req.user._id, 'product.update', product.id, { name: product.name, ...body });
  res.json(product);
}));

productsRouter.post('/:id/image', image.single('image'), h(async (req, res) => {
  const type = req.file && sniff(req.file.buffer);
  if (!type || !type.startsWith('image/')) throw new HttpError(400, 'Image PNG, JPG ou WebP de 2 Mo maximum');
  const product = await Product.findById(req.params.id);
  if (!product) throw new HttpError(404, 'Produit introuvable');
  const old = product.image;
  product.image = await saveFile(req.file!.buffer, 'produit', type, 'product');
  await product.save();
  if (old) await deleteFile(old);
  res.json(product);
}));

productsRouter.post('/:id/variants', h(async (req, res) => {
  if (!await Product.exists({ _id: req.params.id })) throw new HttpError(404, 'Produit introuvable');
  const v = await Variant.create({ ...variant.parse(req.body), product: req.params.id });
  await audit(req.user._id, 'variant.create', v.id, { sku: v.sku });
  res.status(201).json(v);
}));

productsRouter.patch('/variants/:id', h(async (req, res) => {
  const body = z.object({
    cost: z.number().min(0), minStock: z.number().int().min(0), tiers, active: z.boolean(),
  }).partial().strict().parse(req.body);
  const before = await Variant.findById(req.params.id).lean();
  if (!before) throw new HttpError(404, 'Variante introuvable');
  const after = await Variant.findByIdAndUpdate(req.params.id, body, { returnDocument: 'after' });
  await audit(req.user._id, 'variant.update', req.params.id, {
    sku: before.sku, before: { cost: before.cost, tiers: before.tiers }, after: body,
  });
  res.json(after);
}));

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
