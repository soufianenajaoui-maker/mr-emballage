/** Creates (or resets) an admin account. The password is typed by the owner and never stored in clear. */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';
import { User, Session } from '../src/models.js';
import { normalizePhone } from '../src/domain/phone.js';

let hidden = false;
const output = new Writable({ write(chunk, _enc, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const rl = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
const lines = rl[Symbol.asyncIterator]();
async function ask(question: string, secret = false) {
  process.stdout.write(question);
  hidden = secret;
  const answer = (await lines.next()).value ?? '';
  hidden = false;
  if (secret) process.stdout.write('\n');
  return answer.trim();
}

await mongoose.connect(config.mongoUri);
try {
  const name = await ask('Nom : ');
  const phone = normalizePhone(await ask('Téléphone : '));
  const email = (await ask('Email (pour le mot de passe oublié) : ')).toLowerCase();
  const password = await ask('Mot de passe (8 caractères min, invisible) : ', true);
  if (name.length < 2 || !phone || password.length < 8) throw new Error('Nom, téléphone ou mot de passe invalide');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.findOneAndUpdate(
    { phone },
    { name, phone, role: 'admin', active: true, passwordHash, failedLogins: 0, ...(email ? { email } : {}), $unset: { lockUntil: 1 } },
    { upsert: true, returnDocument: 'after', runValidators: true },
  );
  await Session.deleteMany({ user: user!._id });
  console.log('Compte admin prêt.');
} finally {
  rl.close();
  await mongoose.disconnect();
}
