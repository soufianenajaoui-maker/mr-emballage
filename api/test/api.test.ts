import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-only-secret-test-only-secret-123';
const { createApp } = await import('../src/app.js');
const { seedCategories } = await import('../src/services/seed.js');
const { User, Variant, Order, StockMovement } = await import('../src/models.js');

let replset: MongoMemoryReplSet | undefined;
const app = createApp();
let admin: string, agent1: string, agent2: string, variantId: string;

async function makeUser(name: string, phone: string, role: string) {
  await User.create({ name, phone, role, passwordHash: await bcrypt.hash('password123', 4) });
  const res = await request(app).post('/api/auth/login').send({ identifier: phone, password: 'password123' });
  return res.body.accessToken as string;
}
const as = (token: string) => ({
  get: (url: string) => request(app).get(url).auth(token, { type: 'bearer' }),
  post: (url: string) => request(app).post(url).auth(token, { type: 'bearer' }),
  patch: (url: string) => request(app).patch(url).auth(token, { type: 'bearer' }),
});
const newOrder = (phone: string, qty = 100) => as(admin).post('/api/orders').send({
  customer: { name: 'Client', phone }, items: [{ variantId, qty }], shippingFee: 30,
});
const setStatus = (token: string, id: string, status: string, extra = {}) =>
  as(token).post(`/api/orders/${id}/status`).send({ status, ...extra });

// MONGODB_URI_TEST (a replica set) if provided, otherwise an in-memory one.
beforeAll(async () => {
  let uri = process.env.MONGODB_URI_TEST;
  if (!uri) {
    replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replset.getUri();
  }
  await mongoose.connect(uri, { dbName: 'mr_emballage_test' });
});
afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); await replset?.stop(); });

beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedCategories();
  admin = await makeUser('Admin', '0600000001', 'admin');
  agent1 = await makeUser('Agent 1', '0600000002', 'agent');
  agent2 = await makeUser('Agent 2', '0600000003', 'agent');
  await as(admin).post('/api/products').send({
    name: 'Sac kraft', category: 'Sacs',
    variants: [{ sku: 'sac-1', cost: 1, minStock: 50, tiers: [{ qty: 50, unitPrice: 2 }, { qty: 500, unitPrice: 1.5 }] }],
  }).expect(201);
  variantId = (await Variant.findOne())!.id;
  await as(admin).post('/api/stock/movements').send({ variantId, type: 'IN', qty: 1000 }).expect(201);
});

const stock = async () => {
  const v = (await Variant.findById(variantId))!;
  return [v.onHand, v.reserved];
};

describe('auth and roles', () => {
  it('rejects anonymous and non-admin access', async () => {
    await request(app).get('/api/orders').expect(401);
    for (const url of ['/api/users', '/api/stock/summary', '/api/audit']) await as(agent1).get(url).expect(403);
  });
  it('rotates refresh tokens', async () => {
    const login = await request(app).post('/api/auth/login').send({ identifier: '0600000001', password: 'password123' });
    const cookie = login.headers['set-cookie'];
    await request(app).post('/api/auth/refresh').set('Cookie', cookie).expect(200);
    await request(app).post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });
  it('cuts a disabled account off immediately', async () => {
    const id = (await User.findOne({ phone: '0600000002' }))!.id;
    await as(admin).patch(`/api/users/${id}`).send({ active: false }).expect(200);
    await as(agent1).get('/api/orders').expect(401);
  });
  it('never sends costs to agents', async () => {
    const res = await as(agent1).get('/api/products/variants').expect(200);
    expect(res.body[0].cost).toBeUndefined();
    await newOrder('0611111111');
    const list = await as(agent1).get('/api/orders').expect(200);
    expect(list.body.orders[0].items[0].unitCost).toBeUndefined();
  });
});

describe('orders', () => {
  it('prices by tier and distributes between agents in turn', async () => {
    const a = (await newOrder('0611111111', 500)).body;
    const b = (await newOrder('0622222222')).body;
    expect(a.total).toBe(780);
    expect(b.total).toBe(230);
    expect(a.assignedTo).not.toBe(b.assignedTo);
    expect((await as(agent1).get('/api/orders')).body.total).toBe(1);
  });

  it('hides another agent\'s order', async () => {
    const o = (await newOrder('0611111111')).body;
    const owner = (await User.findById(o.assignedTo))!.name;
    const other = owner === 'Agent 1' ? agent2 : agent1;
    await as(other).get(`/api/orders/${o._id}`).expect(404);
    await setStatus(other, o._id, 'CONFIRME').expect(404);
  });

  it('flags a duplicate within 48h, whatever the phone format', async () => {
    const first = (await newOrder('0611111111')).body;
    const second = (await newOrder('+212611111111')).body;
    expect(second.duplicateOf).toBe(first._id);
  });

  it('moves stock through confirm, ship and return', async () => {
    const o = (await newOrder('0611111111')).body;
    await setStatus(admin, o._id, 'CONFIRME').expect(200);
    expect(await stock()).toEqual([1000, 100]);
    await setStatus(admin, o._id, 'PREPARE').expect(200);
    await setStatus(admin, o._id, 'EXPEDIE').expect(200);
    expect(await stock()).toEqual([900, 0]);
    const done = await setStatus(admin, o._id, 'RETOURNE').expect(200);
    expect(await stock()).toEqual([1000, 0]);
    expect(done.body.history.map((x: any) => x.status)).toEqual(['NOUVEAU', 'CONFIRME', 'PREPARE', 'EXPEDIE', 'RETOURNE']);
  });

  it('releases the reservation on cancel and requires a reason', async () => {
    const o = (await newOrder('0611111111')).body;
    await setStatus(admin, o._id, 'CONFIRME').expect(200);
    await setStatus(admin, o._id, 'ANNULE').expect(400);
    await setStatus(admin, o._id, 'ANNULE', { reason: 'Trop cher' }).expect(200);
    expect(await stock()).toEqual([1000, 0]);
  });

  it('rolls everything back when shipping without enough stock', async () => {
    const o = (await newOrder('0611111111', 2000)).body;
    await setStatus(admin, o._id, 'CONFIRME').expect(200);
    await setStatus(admin, o._id, 'PREPARE').expect(200);
    await setStatus(admin, o._id, 'EXPEDIE').expect(409);
    expect(await stock()).toEqual([1000, 2000]);
    expect((await Order.findById(o._id))!.status).toBe('PREPARE');
  });

  it('reserves only once when confirmed twice at the same time', async () => {
    const o = (await newOrder('0611111111')).body;
    const results = await Promise.all([setStatus(admin, o._id, 'CONFIRME'), setStatus(admin, o._id, 'CONFIRME')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stock()).toEqual([1000, 100]);
    expect(await StockMovement.countDocuments({ type: 'RESERVE' })).toBe(1);
  });

  it('counts no-answer attempts and requires a future callback', async () => {
    const o = (await newOrder('0611111111')).body;
    await setStatus(admin, o._id, 'PAS_DE_REPONSE');
    const second = await setStatus(admin, o._id, 'PAS_DE_REPONSE');
    expect(second.body.attempts).toBe(2);
    await setStatus(admin, o._id, 'REPORTE').expect(400);
    await setStatus(admin, o._id, 'REPORTE', { callbackAt: new Date(Date.now() + 3600e3) }).expect(200);
  });

  it('imports Excel rows and reports the bad ones', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('x');
    ws.addRow(['nom', 'telephone', 'sku', 'quantite']);
    ws.addRow(['Ali', 661234567, 'SAC-1', 100]);
    ws.addRow(['Sara', '0662', 'SAC-1', 100]);
    ws.addRow(['Omar', '0663333333', 'NOPE', 1]);
    const res = await as(admin).post('/api/orders/import')
      .attach('file', Buffer.from(await wb.xlsx.writeBuffer()), 'c.xlsx').expect(200);
    expect(res.body.created).toBe(1);
    expect(res.body.errors.map((e: any) => e.row)).toEqual([3, 4]);
  });

  it('serves the agent one order at a time, then the next', async () => {
    await User.updateOne({ phone: '0600000003' }, { active: false });
    const a = (await newOrder('0611111111')).body;
    const b = (await newOrder('0622222222')).body;
    const first = (await as(agent1).get('/api/orders/queue')).body;
    expect([first.order._id, first.due]).toEqual([a._id, 2]);
    expect(first.order.items[0].unitCost).toBeUndefined();
    expect((await as(agent1).get(`/api/orders/queue?skip=${a._id}`)).body.order._id).toBe(b._id);
    await setStatus(agent1, a._id, 'PAS_DE_REPONSE').expect(200);
    const after = (await as(agent1).get('/api/orders/queue')).body;
    expect([after.order._id, after.due, after.waiting]).toEqual([b._id, 1, 1]);
  });

  it('hands pending calls to another agent when one is disabled', async () => {
    const o = (await newOrder('0611111111')).body;
    await as(admin).patch(`/api/users/${o.assignedTo}`).send({ active: false }).expect(200);
    const moved = (await Order.findById(o._id))!;
    expect(String(moved.assignedTo)).not.toBe(o.assignedTo);
    expect(moved.assignedTo).toBeTruthy();
  });

  it('gives the dashboard and the export to the admin only', async () => {
    await newOrder('0611111111');
    const day = new Date().toISOString().slice(0, 10);
    const query = `from=${day.slice(0, 8)}01&to=${day.slice(0, 8)}28`;
    await as(agent1).get(`/api/dashboard?${query}`).expect(403);
    await as(admin).get('/api/dashboard?from=2020-01-01&to=2027-01-01').expect(400);
    const res = await as(admin).get(`/api/dashboard?from=2000-01-01&to=2000-02-01`).expect(200);
    expect(res.body.pipeline.toConfirm).toBe(1);
    await as(admin).get(`/api/dashboard/export?${query}`).expect(200).expect('content-disposition', /xlsx/);
  });

  it('runs a courier round: dispatch, report, cash handover', async () => {
    await as(admin).post('/api/users').send({ name: 'Livreur', phone: '0600000009', role: 'livreur', password: 'courier-password' }).expect(201);
    const login = await request(app).post('/api/auth/login').send({ identifier: '0600000009', password: 'courier-password' }).expect(200);
    const courier = login.body.accessToken as string;
    const courierId = login.body.user.id as string;
    await as(courier).get('/api/orders').expect(403);
    await as(courier).get('/api/deliveries').expect(403);
    await as(agent1).get('/api/courier').expect(403);

    const a = (await newOrder('0611111111')).body;
    const b = (await newOrder('0622222222')).body;
    await as(admin).post('/api/deliveries/dispatch').send({ orderIds: [a._id], courierId }).expect(409); // not confirmed yet
    await setStatus(admin, a._id, 'CONFIRME').expect(200);
    await setStatus(admin, b._id, 'CONFIRME').expect(200);
    await as(admin).post('/api/deliveries/dispatch').send({ orderIds: [a._id, b._id], courierId }).expect(200);
    expect((await Order.findById(a._id))!.stockState).toBe('out');

    const round = (await as(courier).get('/api/courier')).body;
    expect(round.today).toHaveLength(2);
    expect(JSON.stringify(round)).not.toContain('unitCost');

    await as(courier).post(`/api/courier/${a._id}`).send({ result: 'delivered' }).expect(200);
    await as(courier).post(`/api/courier/${a._id}`).send({ result: 'delivered' }).expect(409);
    await as(courier).post(`/api/courier/${b._id}`).send({ result: 'postponed', date: '2000-01-01' }).expect(400);
    await as(courier).post(`/api/courier/${b._id}`).send({ result: 'refused' }).expect(200);
    const after = (await as(courier).get('/api/courier')).body;
    expect([after.today.length, after.refused.length, after.delivered.length, after.cash]).toEqual([0, 1, 1, a.total]);
    await setStatus(admin, b._id, 'RETOURNE').expect(200);

    await as(admin).post('/api/deliveries/settle').send({ courierId, expected: a.total + 1 }).expect(409);
    await as(admin).post('/api/deliveries/settle').send({ courierId, expected: a.total }).expect(200);
    await as(admin).post('/api/deliveries/settle').send({ courierId, expected: a.total }).expect(409);
    expect((await as(courier).get('/api/courier')).body.cash).toBe(0);
    const stats = (await as(admin).get('/api/users/stats')).body[courierId];
    expect(stats).toEqual({ delivered: 1, cash: a.total });
  });
});
