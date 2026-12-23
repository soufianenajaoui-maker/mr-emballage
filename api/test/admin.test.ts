import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-only-secret-test-only-secret-123';
const { createApp } = await import('../src/app.js');
const { seedCategories } = await import('../src/services/seed.js');
const { User, Category } = await import('../src/models.js');

let replset: MongoMemoryReplSet | undefined;
const app = createApp();
let admin: string;
const login = (identifier: string, password = 'password123') => request(app).post('/api/auth/login').send({ identifier, password });
const as = (method: 'get' | 'post' | 'patch' | 'delete', url: string) => request(app)[method](url).auth(admin, { type: 'bearer' });
const variant = (sku: string, extra = {}) => ({ sku, tiers: [{ qty: 100, unitPrice: 2 }], ...extra });

beforeAll(async () => {
  let uri = process.env.MONGODB_URI_TEST;
  if (!uri) {
    replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replset.getUri();
  }
  await mongoose.connect(uri, { dbName: 'mr_emballage_admin_test' });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedCategories();
  const passwordHash = await bcrypt.hash('password123', 4);
  await User.create({ name: 'Admin', phone: '0600000001', email: 'admin@example.com', role: 'admin', passwordHash });
  await User.create({ name: 'Locked', phone: '0600000002', email: 'locked@example.com', role: 'agent', passwordHash });
  admin = (await login('ADMIN@example.com')).body.accessToken;
});
afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); await replset?.stop(); });

describe('login security', () => {
  it('locks an account after 5 failures, whichever identifier is used next', async () => {
    for (let i = 0; i < 5; i++) await login('0600000002', 'wrong-password').expect(401);
    await login('0600000002').expect(429);
    await login('locked@example.com').expect(429);
  });
  it('resets a password once with a valid link, and never says if an email exists', async () => {
    await request(app).post('/api/auth/forgot').send({ email: 'nobody@example.com' }).expect(200);
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ phone: '0600000002' }, { resetHash: crypto.createHash('sha256').update(token).digest('hex'), resetExpires: new Date(Date.now() + 60_000) });
    await request(app).post('/api/auth/reset').send({ token, password: 'brand-new-password' }).expect(200);
    await request(app).post('/api/auth/reset').send({ token, password: 'another-password' }).expect(400);
    expect((await User.findOne({ phone: '0600000002' }).select('+lockUntil'))!.lockUntil).toBeUndefined();
  });
  it('never returns password or reset data', async () => {
    const res = await as('get', '/api/users').expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|resetHash|failedLogins/);
  });
});

describe('products', () => {
  const create = (name: string, sku: string) => as('post', '/api/products').send({
    name, category: 'Sacs', customizable: true, clichePrice: 300, variants: [variant(sku, { initialStock: 500, packSize: 50 })],
  });
  it('gives unique slugs, initial stock and shows changes on the shop', async () => {
    await create('Sac Été', 'A-1').expect(201);
    await create('Sac Été', 'A-2').expect(201);
    const shop = (await request(app).get('/api/shop/products')).body;
    expect(shop.map((p: any) => p.slug).sort()).toEqual(['sac-ete', 'sac-ete-2']);
    const one = (await request(app).get('/api/shop/products/sac-ete').expect(200)).body;
    expect(one.print.clichePrice).toBe(300);
    expect(one.variants[0]).toMatchObject({ packSize: 50, inStock: true });
  });
  it('sells by whole packs', async () => {
    const id = (await request(app).get('/api/shop/products/sac-ete')).body.variants[0].id;
    const order = (qty: number) => request(app).post('/api/shop/orders')
      .send({ customer: { name: 'Client', phone: '0611111111', city: 'Rabat', address: 'Centre' }, items: [{ variantId: id, qty }] });
    await order(120).expect(400);
    await order(150).expect(201);
  });
  it('deletes only what was never ordered', async () => {
    const list = (await as('get', '/api/products')).body;
    const ordered = list.find((p: any) => p.slug === 'sac-ete');
    const free = list.find((p: any) => p.slug === 'sac-ete-2');
    await as('delete', `/api/products/${ordered._id}`).expect(409);
    await as('delete', `/api/products/${free._id}`).expect(200);
  });
  it('renames a category on its products and protects used ones', async () => {
    const id = (await Category.findOne({ name: 'Sacs' }))!.id;
    await as('delete', `/api/categories/${id}`).expect(409);
    await as('patch', `/api/categories/${id}`).send({ name: 'Sacs kraft' }).expect(200);
    expect((await as('get', '/api/products')).body[0].category).toBe('Sacs kraft');
  });
});
