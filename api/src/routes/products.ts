import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { Product, Variant, Category, Order, StockMovement, type Id } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { audit } from '../services/audit.js';
import { deleteFile, saveFile, sniff } from '../services/files.js';

const tiers = z.array(z.object({ qty: z.number().int().min(1), unitPrice: z.number().min(0) })).min(1, 'Ajoutez au moins un prix');
const variantFields = {
  sku: z.string().trim().min(2).transform((s) => s.toUpperCase()),
  size: z.string().trim(),
  material: z.string().trim(),
  color: z.string().trim(),
  packSize: z.number().int().min(1),
  cost: z.number().min(0),
  minStock: z.number().int().min(0),
  tiers,
};
const newVariant = z.object({ ...variantFields, initialStock: z.number().int().min(0) })
  .partial({ size: true, material: true, color: true, packSize: true, cost: true, minStock: true, initialStock: true });

const productFields = {
  name: z.string().trim().min(2),
  category: z.string().trim().min(2),
  description: z.string().trim().max(4000),
  active: z.boolean(),
  slug: z.string().trim().max(80),
  seoTitle: z.string().trim().max(70),
  seoDescription: z.string().trim().max(170),
  customizable: z.boolean(),
  printColorsMax: z.number().int().min(1).max(6),
  clichePrice: z.number().min(0),
  productionDays: z.number().int().min(0).max(365),
};

export const slugify = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

/** A free slug based on the wished one (or the name). */
async function uniqueSlug(wished: string, ownId?: string) {
  const base = slugify(wished) || 'produit';
  // A slug shaped like a database id would be mistaken for one by the shop.
  for (let n = 1; ; n++) {
    const slug = n === 1 && !/^[a-f0-9]{24}$/.test(base) ? base : `${base}-${n}`;
    if (!await Product.exists({ slug, _id: { $ne: ownId } })) return slug;
  }
}

async function addVariant(productId: Id, input: z.infer<typeof newVariant>, by: string) {
  const { initialStock = 0, ...fields } = input;
  const v = await Variant.create({ ...fields, product: productId, onHand: initialStock });
  if (initialStock) await StockMovement.create({ variant: v._id, type: 'IN', qty: initialStock, reason: 'Stock initial', by });
  return v;
}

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

productsRouter.get('/', h(async (_req, res) => {
  const [products, variants] = await Promise.all([Product.find().sort({ createdAt: -1 }).lean(), Variant.find().sort({ sku: 1 }).lean()]);
  res.json(products.map((p) => ({ ...p, variants: variants.filter((v) => String(v.product) === String(p._id)) })));
}));

productsRouter.get('/:id', h(async (req, res) => {
  const product = await Product.findById(req.params.id).lean();
  if (!product) throw new HttpError(404, 'Produit introuvable');
  res.json({ ...product, variants: await Variant.find({ product: product._id }).sort({ sku: 1 }) });
}));

async function assertCategory(name: string) {
  if (!await Category.exists({ name })) throw new HttpError(400, 'Catégorie inconnue');
}

productsRouter.post('/', h(async (req, res) => {
  const body = z.object({ ...productFields, variants: z.array(newVariant).min(1) })
    .partial({ description: true, active: true, slug: true, seoTitle: true, seoDescription: true, customizable: true, printColorsMax: true, clichePrice: true, productionDays: true })
    .parse(req.body);
  await assertCategory(body.category);
  const skus = body.variants.map((v) => v.sku);
  if (new Set(skus).size !== skus.length || await Variant.exists({ sku: { $in: skus } })) {
    throw new HttpError(409, 'SKU déjà utilisé');
  }
  const { variants, slug, ...fields } = body;
  const product = await Product.create({ ...fields, slug: await uniqueSlug(slug || body.name) });
  for (const v of variants) await addVariant(product._id, v, req.user._id);
  await audit(req.user._id, 'product.create', product.id, { name: body.name });
  res.status(201).json(product);
}));

productsRouter.patch('/:id', h(async (req, res) => {
  // `images` can only reorder or drop existing pictures.
  const body = z.object({ ...productFields, images: z.array(z.string().length(24)) }).partial().strict().parse(req.body);
  const product = await Product.findById(req.params.id);
  if (!product) throw new HttpError(404, 'Produit introuvable');
  if (body.category) await assertCategory(body.category);
  const { images, slug, ...fields } = body;
  product.set(fields);
  if (slug !== undefined) product.slug = await uniqueSlug(slug || product.name, product.id);
  let dropped: unknown[] = [];
  if (images) {
    const current = product.images.map(String);
    if (images.some((i) => !current.includes(i)) || new Set(images).size !== images.length) throw new HttpError(400, 'Images invalides');
    dropped = current.filter((i) => !images.includes(i));
    product.set('images', images);
  }
  await product.save();
  await Promise.all(dropped.map(deleteFile));
  await audit(req.user._id, 'product.update', product.id, { name: product.name, ...body });
  res.json(product);
}));

const picture = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

productsRouter.post('/:id/images', picture.single('image'), h(async (req, res) => {
  const type = req.file && sniff(req.file.buffer);
  if (!type || !type.startsWith('image/')) throw new HttpError(400, 'Image PNG, JPG ou WebP de 2 Mo maximum');
  const product = await Product.findById(req.params.id);
  if (!product) throw new HttpError(404, 'Produit introuvable');
  if (product.images.length >= 8) throw new HttpError(400, '8 photos maximum');
  const file = await saveFile(req.file!.buffer, 'produit', type, 'product');
  await Product.updateOne({ _id: product._id }, { $push: { images: file } });
  res.status(201).json({ id: String(file) });
}));

/** History must stay readable: anything already ordered can only be disabled. */
async function assertNeverOrdered(filter: object) {
  if (await Order.exists(filter)) throw new HttpError(409, 'Déjà présent dans des commandes : désactivez-le au lieu de le supprimer');
}

productsRouter.delete('/:id', h(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new HttpError(404, 'Produit introuvable');
  await assertNeverOrdered({ 'items.product': product._id });
  const ids = (await Variant.find({ product: product._id }).select('_id')).map((v) => v._id);
  await StockMovement.deleteMany({ variant: { $in: ids } });
  await Variant.deleteMany({ product: product._id });
  await Promise.all(product.images.map(deleteFile));
  await product.deleteOne();
  await audit(req.user._id, 'product.delete', product.id, { name: product.name });
  res.json({ ok: true });
}));

productsRouter.post('/:id/variants', h(async (req, res) => {
  if (!await Product.exists({ _id: req.params.id })) throw new HttpError(404, 'Produit introuvable');
  const v = await addVariant(req.params.id, newVariant.parse(req.body), req.user._id);
  await audit(req.user._id, 'variant.create', v.id, { sku: v.sku });
  res.status(201).json(v);
}));

productsRouter.patch('/variants/:id', h(async (req, res) => {
  const body = z.object({ ...variantFields, active: z.boolean() }).partial().strict().parse(req.body);
  const before = await Variant.findById(req.params.id).lean();
  if (!before) throw new HttpError(404, 'Variante introuvable');
  const after = await Variant.findByIdAndUpdate(req.params.id, body, { returnDocument: 'after' });
  await audit(req.user._id, 'variant.update', req.params.id, {
    sku: before.sku, before: { cost: before.cost, tiers: before.tiers }, after: body,
  });
  res.json(after);
}));

productsRouter.delete('/variants/:id', h(async (req, res) => {
  const v = await Variant.findById(req.params.id);
  if (!v) throw new HttpError(404, 'Variante introuvable');
  await assertNeverOrdered({ 'items.variant': v._id });
  if (await Variant.countDocuments({ product: v.product }) === 1) throw new HttpError(409, 'Un produit garde au moins une variante');
  await StockMovement.deleteMany({ variant: v._id });
  await v.deleteOne();
  await audit(req.user._id, 'variant.delete', v.id, { sku: v.sku });
  res.json({ ok: true });
}));

export const categoriesRouter = Router();
categoriesRouter.use(auth('admin'));
const categoryName = z.object({ name: z.string().trim().min(2).max(40) });

categoriesRouter.get('/', h(async (_req, res) => {
  const [list, counts] = await Promise.all([
    Category.find().sort({ position: 1, name: 1 }).lean(),
    Product.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  res.json(list.map((c) => ({ ...c, products: counts.find((x) => x._id === c.name)?.n ?? 0 })));
}));

categoriesRouter.post('/', h(async (req, res) => {
  const { name } = categoryName.parse(req.body);
  const category = await Category.create({ name, position: await Category.countDocuments() });
  await audit(req.user._id, 'category.create', category.id, { name });
  res.status(201).json(category);
}));

categoriesRouter.patch('/:id', h(async (req, res) => {
  const { name } = categoryName.parse(req.body);
  const category = await Category.findById(req.params.id);
  if (!category) throw new HttpError(404, 'Catégorie introuvable');
  const old = category.name;
  category.name = name;
  await category.save();
  await Product.updateMany({ category: old }, { category: name });
  await audit(req.user._id, 'category.update', category.id, { name, old });
  res.json(category);
}));

categoriesRouter.delete('/:id', h(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw new HttpError(404, 'Catégorie introuvable');
  if (await Product.exists({ category: category.name })) throw new HttpError(409, 'Catégorie utilisée par des produits');
  await category.deleteOne();
  await audit(req.user._id, 'category.delete', category.id, { name: category.name });
  res.json({ ok: true });
}));
