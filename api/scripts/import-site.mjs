/**
 * Copies the catalogue of www.mremballage.ma into this application, through its API.
 *   npm run import-site                      -> the local demo
 *   npm run import-site -- https://my-api    -> a deployed API
 * Products whose SKU already exists are skipped, so it can be run again.
 */
import { createInterface } from 'node:readline';

const SITE = 'https://www.mremballage.ma';
const API = (process.argv[2] ?? 'http://localhost:4000').replace(/\/$/, '') + '/api';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', agrave: 'à', acirc: 'â', ccedil: 'ç', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', icirc: 'î', iuml: 'ï', ocirc: 'ô', ugrave: 'ù', ucirc: 'û', Agrave: 'À', Eacute: 'É', Egrave: 'È', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', oelig: 'œ', deg: '°', times: '×' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
  : ENTITIES[e] ?? m));
const text = (html) => decode(html.replace(/<li[^>]*>/g, '\n• ').replace(/<(br|\/p|\/h\d|\/ul)[^>]*>/g, '\n').replace(/<[^>]+>/g, ''))
  .replace(/[ \t\r\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'catalogue-import' }, signal: AbortSignal.timeout(90_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      if (attempt === 3) throw new Error(`${url} : ${e.message}`);
    }
  }
}
const page = async (url) => (await (await download(url))?.text())?.replace(/<!--[\s\S]*?-->/g, '') ?? '';
const productLinks = (html) => [...html.matchAll(/href="https:\/\/(?:www\.)?mremballage\.ma\/produits\/([^"]+)"/g)]
  .map((m) => decode(m[1]).trim()).filter((s) => s !== 'promotions');

/** Follows the pages of a list until one brings nothing new. */
async function listed(url) {
  const found = new Set();
  for (let n = 1; n <= 30; n++) {
    const before = found.size;
    for (const slug of productLinks(await page(`${url}?page=${n}`))) found.add(slug);
    if (found.size === before) break;
  }
  return found;
}

/** Each product goes into the smallest category that lists it. */
async function categoriesOfSite() {
  const home = await page(`${SITE}/`);
  const names = new Map();
  for (const [, key, label] of home.matchAll(/href="https:\/\/www\.mremballage\.ma\/categories\/([^"/]+)\/produits"[^>]*>([\s\S]*?)<\/a>/g)) {
    const name = text(label).replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
    if (name && !names.has(key)) names.set(key, name.charAt(0).toUpperCase() + name.slice(1));
  }
  const lists = [];
  for (const [key, name] of names) lists.push({ name, slugs: await listed(`${SITE}/categories/${key}/produits`) });
  return lists.filter((c) => c.slugs.size).sort((a, b) => a.slugs.size - b.slugs.size);
}

function parseProduct(html) {
  const name = text(html.match(/class="details-name">([\s\S]*?)</)?.[1] ?? '');
  if (!name) return null;
  const sku = text(html.match(/SKU:\s*<span>([\s\S]*?)<\/span>/)?.[1] ?? '').toUpperCase();
  const price = Number(html.match(/id="productPrice"[^>]*value="([\d.]*)"/)?.[1] || 0);
  const packs = [...html.matchAll(/data-pack_price="([\d.]*)"\s*data-print_price="([\d.]*)"\s*data-print_2_price="([\d.]*)">\s*(\d+)\s*</g)]
    .map(([, unit, one, two, qty]) => ({ qty: Number(qty), unitPrice: Number(unit) || price, one: Number(one), two: Number(two) }))
    .sort((a, b) => a.qty - b.qty);
  const gallery = html.match(/class="details-preview">([\s\S]*?)<\/ul>/)?.[1] ?? '';
  const images = [...new Set([...gallery.matchAll(/src="([^"]+)"/g)].map((m) => m[1]))];
  const long = html.match(/class="tab-descrip">([\s\S]*?)<\/div>/)?.[1] ?? '';
  const colors = /data-imp="2"/.test(html) ? 2 : /data-imp="1"/.test(html) ? 1 : 0;
  const printing = colors && packs[0]?.one > 0
    ? `Avec votre logo : +${packs[0].one} DH par pièce (1 couleur)${colors === 2 && packs[0].two > 0 ? `, +${packs[0].two} DH par pièce (2 couleurs)` : ''}.`
    : '';
  return {
    name,
    sku,
    description: [printing, text(long)].filter(Boolean).join('\n').slice(0, 4000),
    colors: printing ? colors : 0,
    tiers: packs.length ? packs.map(({ qty, unitPrice }) => ({ qty, unitPrice })) : [{ qty: 1, unitPrice: price }],
    images,
  };
}

async function credentials() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (label) => { process.stdout.write(label); return (await lines.next()).value?.trim() ?? ''; };
  const identifier = await ask('Téléphone (ou email) du compte admin : ');
  const password = await ask('Mot de passe : ');
  rl.close();
  return { identifier, password };
}

let token = '';
async function api(path, body, method = body ? 'POST' : 'GET') {
  const form = body instanceof FormData;
  const res = await fetch(API + path, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && !form && { 'Content-Type': 'application/json' }) },
    body: body && (form ? body : JSON.stringify(body)),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `HTTP ${res.status}`), { status: res.status });
  return data;
}

let cookie;
async function login(who) {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(who) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  token = data.accessToken;
  cookie = Date.now();
}

const who = await credentials();
await login(who).catch((e) => { console.error(`Connexion impossible : ${e.message}`); process.exit(1); });

console.log('Lecture du site…');
const categories = await categoriesOfSite();
const slugs = await listed(`${SITE}/produits`);
for (const c of categories) for (const s of c.slugs) slugs.add(s);

const known = new Set((await api('/categories')).map((c) => c.name));
const existing = await api('/products');
const skus = new Set(existing.flatMap((p) => p.variants.map((v) => v.sku)));

let done = 0;
let skipped = 0;
let lostImages = 0;
const failed = [];
for (const slug of slugs) {
  try {
    // The access token expires after 15 minutes.
    if (Date.now() - cookie > 10 * 60_000) await login(who);
    const p = parseProduct(await page(`${SITE}/produits/${slug}`) /* fetch encodes what is not already encoded */);
    if (!p) throw new Error('page illisible');
    const sku = p.sku || `MR-${slug.replace(/[^a-z0-9]+/gi, '-').slice(0, 30).toUpperCase()}`;
    if (skus.has(sku)) { skipped++; continue; }
    const category = categories.find((c) => c.slugs.has(slug))?.name ?? 'Divers';
    if (!known.has(category)) { await api('/categories', { name: category }); known.add(category); }
    const created = await api('/products', {
      name: p.name,
      category,
      description: p.description,
      active: p.tiers[0].unitPrice > 0,
      customizable: p.colors > 0,
      ...(p.colors && { printColorsMax: p.colors }),
      variants: [{ sku, tiers: p.tiers }],
    });
    skus.add(sku);
    for (const url of p.images.slice(0, 8)) {
      try {
        const res = await download(url);
        const form = new FormData();
        form.append('image', new Blob([await res.arrayBuffer()]), url.split('/').pop());
        await api(`/products/${created._id}/images`, form);
      } catch {
        lostImages++;
      }
    }
    console.log(`${++done}. ${p.name}`);
  } catch (e) {
    failed.push(`${slug} : ${e.message}`);
  }
}

// The four sample products of the demo are no longer useful.
for (const p of existing.filter((x) => x.variants.every((v) => v.sku.startsWith('DEMO-')))) {
  await api(`/products/${p._id}`, undefined, 'DELETE').catch(() => api(`/products/${p._id}`, { active: false }, 'PATCH'));
}

console.log(`\nTerminé : ${done} produits ajoutés, ${skipped} déjà présents, ${lostImages} image(s) non copiée(s), ${failed.length} échec(s).`);
failed.forEach((f) => console.log('  -', f));
