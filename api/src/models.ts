import { Schema, model, Types } from 'mongoose';
import { STATUSES } from './domain/orderStatus.js';

const id = (ref: string) => ({ type: Schema.Types.ObjectId, ref });
export const ROLES = ['admin', 'agent', 'livreur', 'production'] as const;
export const SOURCES = ['manuel', 'whatsapp', 'excel', 'site'] as const;

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true },
  email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
  passwordHash: { type: String, required: true, select: false },
  failedLogins: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, select: false },
  resetHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
  role: { type: String, enum: ROLES, required: true },
  active: { type: Boolean, default: true },
  lastLoginAt: Date,
  // Agents only: an empty list means "no restriction".
  allowedSources: { type: [String], default: [] },
  allowedProducts: { type: [id('Product')], default: [] },
  lastAssignedAt: { type: Date, default: new Date(0) },
}, { timestamps: true }));

const sessionSchema = new Schema({
  user: { ...id('User'), required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
export const Session = model('Session', sessionSchema);

export const Product = model('Product', new Schema({
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  active: { type: Boolean, default: true },
  description: { type: String, default: '' },
  images: [Schema.Types.ObjectId], // first one is the cover
  slug: { type: String, unique: true, sparse: true },
  seoTitle: { type: String, default: '' },
  seoDescription: { type: String, default: '' },
  customizable: { type: Boolean, default: false },
  printColorsMax: { type: Number, default: 2 },
  clichePrice: { type: Number, default: 0 },
  productionDays: { type: Number, default: 0 },
}, { timestamps: true }));

export const Category = model('Category', new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  position: { type: Number, default: 0 },
}));

export const Variant = model('Variant', new Schema({
  product: { ...id('Product'), required: true, index: true },
  sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
  size: { type: String, default: '' },
  material: { type: String, default: '' },
  color: { type: String, default: '' },
  packSize: { type: Number, default: 1, min: 1 }, // pieces per pack; quantities are multiples of it
  cost: { type: Number, default: 0, min: 0 },
  tiers: [{ _id: false, qty: { type: Number, min: 1 }, unitPrice: { type: Number, min: 0 } }],
  onHand: { type: Number, default: 0 },
  reserved: { type: Number, default: 0 },
  minStock: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true }));

export const StockMovement = model('StockMovement', new Schema({
  variant: { ...id('Variant'), required: true, index: true },
  type: { type: String, enum: ['IN', 'RESERVE', 'RELEASE', 'OUT', 'RETURN', 'ADJUST', 'INVENTORY'], required: true },
  qty: { type: Number, required: true },
  reason: String,
  order: id('Order'),
  by: id('User'),
}, { timestamps: true }));

const orderSchema = new Schema({
  number: { type: String, required: true, unique: true },
  source: { type: String, enum: SOURCES, required: true },
  customer: {
    name: { type: String, required: true },
    phone: { type: String, required: true, index: true },
    city: { type: String, default: '' },
    address: { type: String, default: '' },
  },
  items: [{
    _id: false,
    variant: { ...id('Variant'), required: true },
    product: id('Product'),
    sku: String,
    label: String,
    qty: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, default: 0 },
  }],
  shippingFee: { type: Number, default: 0, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['cod', 'virement'], default: 'cod' },
  status: { type: String, enum: STATUSES, default: 'NOUVEAU', index: true },
  attempts: { type: Number, default: 0 },
  callbackAt: Date,
  cancelReason: String,
  assignedTo: { ...id('User'), index: true },
  duplicateOf: id('Order'),
  courier: { ...id('User'), index: true },
  delivery: { // latest report of the courier while the parcel is out
    result: { type: String, enum: ['no_answer', 'postponed', 'refused'] },
    date: Date,
    attempts: { type: Number, default: 0 },
  },
  collected: Number, // cash the courier received
  settlement: id('Settlement'), // set once that cash has been handed over
  stockState: { type: String, enum: ['none', 'reserved', 'out', 'returned'], default: 'none' },
  notes: [{ _id: false, text: String, by: id('User'), at: Date }],
  files: [{ id: Schema.Types.ObjectId, kind: { type: String, enum: ['logo', 'bat'] }, name: String, at: Date }],
  history: [{ _id: false, status: String, by: id('User'), at: Date, note: String }],
}, { timestamps: true, optimisticConcurrency: true });
orderSchema.index({ createdAt: -1 });
export const Order = model('Order', orderSchema);

// Cash handed over by a courier.
export const Settlement = model('Settlement', new Schema({
  courier: { ...id('User'), required: true },
  amount: { type: Number, required: true },
  orders: [id('Order')],
  by: id('User'),
}, { timestamps: true }));

export const Counter = model('Counter', new Schema({ _id: String, seq: Number }));
export const Settings = model('Settings', new Schema({
  _id: String,
  autoAssign: { type: Boolean, default: true },
  feeCasa: Number, // delivery fees of the online shop; unset = confirmed by phone
  feeOther: Number,
  whatsapp: String,
}));

export const QUOTE_STATUSES = ['NOUVEAU', 'TRAITE', 'PERDU'] as const;
export const Quote = model('Quote', new Schema({
  number: { type: String, required: true, unique: true },
  name: String, phone: String, company: String, city: String,
  productType: String, size: String, material: String, color: String,
  printColors: Number, quantity: Number, details: String,
  logo: { id: Schema.Types.ObjectId, name: String },
  status: { type: String, enum: QUOTE_STATUSES, default: 'NOUVEAU' },
}, { timestamps: true }));
export const AuditLog = model('AuditLog', new Schema({
  by: id('User'), action: String, target: String, details: Schema.Types.Mixed,
}, { timestamps: true }));

export type Id = Types.ObjectId | string;
