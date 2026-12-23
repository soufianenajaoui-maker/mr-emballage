/** Local try-out: database, API, sample products and website in one command. Never used in production. */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

if (process.env.NODE_ENV === 'production') throw new Error('The demo must not run in production');

const dbPath = fileURLToPath(new URL('../../.demo-data', import.meta.url));
mkdirSync(dbPath, { recursive: true });
// MongoDB 8 does not start on Windows 10; 7.0 does.
if (process.platform === 'win32') process.env.MONGOMS_VERSION ??= '7.0.24';
console.log('Démarrage… (le premier lancement télécharge MongoDB, quelques minutes)');
const replset = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ dbPath, port: 27777, storageEngine: 'wiredTiger' }],
});

const phone = '0600000000';
const password = randomBytes(5).toString('hex');
Object.assign(process.env, {
  MONGODB_URI: replset.getUri('mr_demo'),
  JWT_SECRET: randomBytes(32).toString('hex'),
  PORT: '4000',
  DEMO: '1',
  WEB_ORIGIN: 'http://localhost:3000',
});
await import('../src/server.js');

const { User, Product, Variant } = await import('../src/models.js');
// A new password at every start, so nothing secret is written in the code.
await User.updateOne(
  { phone },
  { name: 'Admin', role: 'admin', active: true, passwordHash: await bcrypt.hash(password, 10), failedLogins: 0, $unset: { lockUntil: 1 } },
  { upsert: true },
);

if (!await Product.exists({})) {
  const samples = [
    ['Sachet e-commerce', 'Sachets e-commerce', 'DEMO-SE', '28×33', 'Noir', 0.6, [[100, 1.2], [500, 0.95], [1000, 0.85]]],
    ['Sac kraft', 'Sacs', 'DEMO-SK', '30×40', 'Marron', 1.4, [[50, 2.8], [500, 2.3]]],
    ['Boîte postale', 'Boîtes & cartons', 'DEMO-BP', '16×16×5', 'Blanc', 2.1, [[50, 3.9], [250, 3.5]]],
    ['Scotch emballage', 'Protection & scotch', 'DEMO-SC', '48mm', 'Transparent', 5, [[6, 9], [36, 7.5]]],
  ] as const;
  for (const [name, category, sku, size, color, cost, tiers] of samples) {
    const product = await Product.create({ name, category, description: 'Produit de démonstration.', slug: sku.toLowerCase() });
    await Variant.create({
      product: product._id, sku, size, color, cost, onHand: 2000, minStock: 200,
      tiers: tiers.map(([qty, unitPrice]) => ({ qty, unitPrice })),
    });
  }
}

const webDir = fileURLToPath(new URL('../../web/', import.meta.url));
const web = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', '3000'], { cwd: webDir, stdio: 'inherit' });

setTimeout(() => console.log(`
==============================================
  Site      : http://localhost:3000
  Gestion   : http://localhost:3000/admin/login
  Téléphone : ${phone}
  Mot de passe : ${password}
  Arrêter   : Ctrl + C
==============================================`), 6000);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  web.kill();
  await replset.stop({ doCleanup: false }); // keep the data for next time
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
