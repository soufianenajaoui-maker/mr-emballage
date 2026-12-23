import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-only-secret-test-only-secret-123';
const { createApp } = await import('../src/app.js');
const { seedCategories } = await import('../src/services/seed.js');
const { User, Product, Variant, Order, Settings } = await import('../src/models.js');

let replset: MongoMemoryReplSet | undefined;
const app = createApp();
let admin: string, variantId: string, productId: string;
const png = Buffer.from('89504e470d0a1a0a0000000000', 'hex');
const order = (extra: object = {}, qty = 100, phone = '0611111111') => request(app).post('/api/shop/orders').send({
  customer: { name: 'Client Web', phone, city: 'Casablanca', address: 'Maarif' }, items: [{ variantId, qty }], ...extra,
});

beforeAll(async () => {
  let uri = process.env.MONGODB_URI_TEST;
  if (!uri) {
    replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replset.getUri();
  }
  await mongoose.connect(uri, { dbName: 'mr_emballage_shop_test' });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedCategories();
  await User.create({ name: 'Admin', phone: '0600000001', role: 'admin', passwordHash: await bcrypt.hash('password123', 4) });
  admin = (await request(app).post('/api/auth/login').send({ identifier: '0600000001', password: 'password123' })).body.accessToken;
  productId = (await Product.create({ name: 'Boîte pizza', category: 'Boîtes & cartons' })).id;
  variantId = (await Variant.create({ product: productId, sku: 'BP-33', cost: 1, onHand: 500, tiers: [{ qty: 100, unitPrice: 2 }] })).id;
  await Settings.create({ _id: 'main', feeCasa: 25, feeOther: 45 });
});
afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); await replset?.stop(); });

describe('online shop', () => {
  it('lists products without costs or stock levels', async () => {
    const res = await request(app).get('/api/shop/products').expect(200);
    expect(res.body[0].variants[0].inStock).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/cost|onHand|reserved/);
  });
  it('prices the order on the server', async () => {
    const res = await order({ items: [{ variantId, qty: 100, unitPrice: 0 }] }).expect(201);
    expect(res.body.total).toBe(225);
    expect((await Order.findOne({ number: res.body.number }))!.source).toBe('site');
  });
  it('enforces the minimum quantity and refuses bots', async () => {
    await order({}, 10, '0622222222').expect(400);
    await order({ website: 'spam' }, 100, '0622222222').expect(400);
  });
  it('hides a disabled product and refuses to sell it', async () => {
    await request(app).patch(`/api/products/${productId}`).auth(admin, { type: 'bearer' }).send({ active: false }).expect(200);
    expect((await request(app).get('/api/shop/products')).body).toEqual([]);
    await order({}, 100, '0633333333').expect(400);
  });
  it('limits repeated orders from one number', async () => {
    await Product.updateOne({ _id: productId }, { active: true });
    for (let i = 0; i < 5; i++) await order({}, 100, '0644444444').expect(201);
    await order({}, 100, '0644444444').expect(429);
  });
  it('keeps a customer logo private and checks its real type', async () => {
    const quote = (file: Buffer, name: string) => request(app).post('/api/shop/quotes')
      .field('name', 'Sara').field('phone', '0655555555').field('productType', 'Sac kraft')
      .field('printColors', '2').field('quantity', '1000').attach('logo', file, name);
    await quote(Buffer.from('<svg onload=alert(1)>'), 'logo.png').expect(400);
    await quote(png, 'logo.png').expect(201);
    await request(app).get('/api/quotes').expect(401);
    const list = await request(app).get('/api/quotes').auth(admin, { type: 'bearer' }).expect(200);
    await request(app).get(`/api/shop/images/${list.body[0].logo.id}`).expect(404);
    const file = await request(app).get(`/api/quotes/${list.body[0]._id}/logo`).auth(admin, { type: 'bearer' }).expect(200);
    expect(file.headers['content-disposition']).toContain('attachment');
  });
});
