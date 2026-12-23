/** Public endpoints of the online shop. Nothing here may expose costs, stock levels or other customers. */
import { Router } from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Product, Variant, Category, Quote, Settings, Counter } from '../models.js';
import { h, HttpError } from '../http.js';
import { normalizePhone } from '../domain/phone.js';
import { shippingFeeFor } from '../domain/pricing.js';
import { createOrder } from '../services/orders.js';
import { saveFile, sendFile, sniff } from '../services/files.js';
import { notify } from '../services/realtime.js';

export const shopRouter = Router();

// Behind Vercel all visitors can share one IP, so limits are per phone number plus a global ceiling.
const perPhone = rateLimit({
  windowMs: 3600_000, limit: 5, skipFailedRequests: true,
  keyGenerator: (req) => normalizePhone(req.body?.phone ?? req.body?.customer?.phone) ?? 'invalid',
  message: { error: 'Trop de demandes pour ce numéro, réessayez plus tard' },
});
const global = rateLimit({
  windowMs: 15 * 60_000, limit: 100, keyGenerator: () => 'all',
  message: { error: 'Service très sollicité, réessayez dans quelques minutes' },
});

const tiersOf = (v: any) => [...v.tiers].sort((a: any, b: any) => a.qty - b.qty);

const publicProduct = (p: any, variants: any[]) => ({
  id: String(p._id),
  name: p.name,
  category: p.category,
  description: p.description ?? '',
  images: (p.images ?? []).map((i: unknown) => `/api/shop/images/${i}`),
  slug: p.slug || String(p._id),
  isNew: Date.now() - new Date(p.createdAt).getTime() < 30 * 86_400_000,
  seoTitle: p.seoTitle ?? '',
  seoDescription: p.seoDescription ?? '',
  print: p.customizable ? { colorsMax: p.printColorsMax, clichePrice: p.clichePrice, productionDays: p.productionDays } : null,
  variants: variants.map((v) => ({
    id: String(v._id), sku: v.sku, size: v.size, material: v.material, color: v.color, packSize: v.packSize ?? 1,
    tiers: tiersOf(v).map((t: any) => ({ qty: t.qty, unitPrice: t.unitPrice })),
    inStock: v.onHand - v.reserved >= (tiersOf(v)[0]?.qty ?? 1),
  })),
});

async function catalogue(filter: object) {
  const products = await Product.find({ ...filter, active: true }).sort({ createdAt: -1 }).lean<any[]>();
  const variants = await Variant.find({ product: { $in: products.map((p) => p._id) }, active: true }).sort({ sku: 1 }).lean<any[]>();
  return products
    .map((p) => publicProduct(p, variants.filter((v) => String(v.product) === String(p._id))))
    .filter((p) => p.variants.length);
}

async function shopSettings() {
  const s = await Settings.findById('main');
  return { feeCasa: s?.feeCasa ?? null, feeOther: s?.feeOther ?? null, whatsapp: s?.whatsapp ?? '' };
}

shopRouter.get('/products', h(async (_req, res) => { res.json(await catalogue({})); }));
shopRouter.get('/categories', h(async (_req, res) => {
  res.json((await Category.find().sort({ position: 1, name: 1 })).map((c) => c.name));
}));
shopRouter.get('/products/:id', h(async (req, res) => {
  const key = req.params.id;
  const [product] = await catalogue(/^[a-f0-9]{24}$/.test(key) ? { _id: key } : { slug: key });
  if (!product) throw new HttpError(404, 'Produit introuvable');
  res.json(product);
}));
shopRouter.get('/settings', h(async (_req, res) => { res.json(await shopSettings()); }));
shopRouter.get('/images/:id', h(async (req, res) => { await sendFile(res, req.params.id, 'product'); }));

const customer = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(9).max(20),
  city: z.string().trim().min(2).max(60),
  address: z.string().trim().min(3).max(200),
});

shopRouter.post('/orders', global, perPhone, h(async (req, res) => {
  // Prices are never read from the client. `website` is a honeypot that real visitors leave empty.
  const body = z.object({
    customer,
    items: z.array(z.object({ variantId: z.string().length(24), qty: z.number().int().min(1).max(100_000) })).min(1).max(30),
    note: z.string().trim().max(500).optional(),
    website: z.string().max(0).optional(),
  }).parse(req.body);

  for (const item of body.items) {
    const v = await Variant.findOne({ _id: item.variantId, active: true }).populate<{ product: { active: boolean; name: string } }>('product');
    if (!v || !v.product.active) throw new HttpError(400, "Un article de votre panier n'est plus disponible");
    const min = tiersOf(v)[0]?.qty ?? 1;
    if (item.qty < min) throw new HttpError(400, `${v.product.name} : minimum ${min} pièces`);
    if (item.qty % v.packSize) throw new HttpError(400, `${v.product.name} : vendu par paquets de ${v.packSize}`);
  }

  const fees = await shopSettings();
  const order = await createOrder({
    source: 'site',
    customer: body.customer,
    items: body.items,
    shippingFee: shippingFeeFor(body.customer.city, fees),
    note: body.note,
  });
  res.status(201).json({ number: order.number, total: order.total });
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 20, fieldSize: 2000 } });
const text = (max: number) => z.string().trim().max(max).default('');

shopRouter.post('/quotes', global, upload.single('logo'), perPhone, h(async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(9).max(20),
    company: text(80), city: text(60),
    productType: z.string().trim().min(2).max(80),
    size: text(60), material: text(60), color: text(40),
    printColors: z.coerce.number().int().min(1).max(4),
    quantity: z.coerce.number().int().min(1).max(1_000_000),
    details: text(1000),
    website: z.string().max(0).optional(),
  }).parse(req.body);
  const phone = normalizePhone(body.phone);
  if (!phone) throw new HttpError(400, 'Numéro de téléphone invalide');

  let logo;
  if (req.file) {
    const type = sniff(req.file.buffer);
    if (!type || type === 'image/webp') throw new HttpError(400, 'Logo : formats acceptés PNG, JPG, PDF ou AI');
    const name = req.file.originalname.replace(/[^\w.\-]+/g, '_').slice(-80);
    logo = { id: await saveFile(req.file.buffer, name, type, 'logo'), name };
  }
  const counter = await Counter.findByIdAndUpdate('quote', { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  const { website: _honeypot, ...fields } = body;
  const quote = await Quote.create({ ...fields, phone, logo, number: `DEV-${String(counter!.seq).padStart(5, '0')}` });
  notify('quote:new', { id: quote.id, number: quote.number });
  res.status(201).json({ number: quote.number });
}));
