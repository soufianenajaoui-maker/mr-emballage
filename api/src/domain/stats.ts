import { money } from './pricing.js';

export interface StatOrder {
  createdAt: Date;
  status: string;
  source: string;
  total: number;
  shippingFee: number;
  customer: { city?: string | null };
  items: { label?: string | null; sku?: string | null; qty: number; unitPrice: number; unitCost?: number | null }[];
  history: { status?: string | null; at?: Date | null }[];
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Calendar day in Morocco, "YYYY-MM-DD". */
export const dayKey = (date: Date) => dayFormat.format(date);

const reached = (o: StatOrder, status: string) => o.history.some((x) => x.status === status);
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);
export const isCasa = (city = '') => /^(casa|casablanca|dar ?el ?beida|الدار البيضاء)$/i.test(city.trim());

/** "rabat ", "RABAT" and "Rabat" are one city; every spelling of Casablanca too. */
function cityName(city?: string | null) {
  const c = (city ?? '').trim();
  if (!c) return 'Non renseignée';
  return isCasa(c) ? 'Casablanca' : c.charAt(0).toUpperCase() + c.slice(1).toLowerCase();
}

function ranking(rows: Map<string, number>, limit = 5) {
  return [...rows].map(([name, value]) => ({ name, value: money(value) })).sort((a, b) => b.value - a.value).slice(0, limit);
}
const add = (map: Map<string, number>, key: string, n: number) => map.set(key, (map.get(key) ?? 0) + n);

/**
 * Rates are about the orders *received* in the period. Revenue and gross profit are about
 * the orders *delivered* in the period, whenever they were received.
 */
export function periodStats(orders: StatOrder[], from: string, to: string) {
  const inPeriod = (d: Date) => { const k = dayKey(d); return k >= from && k <= to; };
  const received = orders.filter((o) => inPeriod(o.createdAt));
  const real = received.filter((o) => o.status !== 'DOUBLON');
  const confirmed = real.filter((o) => reached(o, 'CONFIRME')).length;
  const shipped = real.filter((o) => reached(o, 'EXPEDIE'));

  const delivered = orders.filter((o) => o.status === 'LIVRE'
    && o.history.some((x) => x.status === 'LIVRE' && x.at && inPeriod(x.at)));
  let revenue = 0;
  let profit = 0;
  let missingCost = 0;
  const products = new Map<string, number>();
  for (const o of delivered) {
    revenue += o.total;
    // Delivery fees are assumed to be paid back to the carrier.
    profit += o.total - o.shippingFee - o.items.reduce((s, i) => s + i.qty * (i.unitCost ?? 0), 0);
    if (o.items.some((i) => !i.unitCost)) missingCost++;
    for (const i of o.items) add(products, i.label || i.sku || '?', i.qty * i.unitPrice);
  }

  const cities = new Map<string, number>();
  const sources = new Map<string, number>();
  const perDay = new Map<string, number>();
  for (const o of real) {
    add(cities, cityName(o.customer.city), 1);
    add(sources, o.source, 1);
    add(perDay, dayKey(o.createdAt), 1);
  }
  const days: { day: string; orders: number }[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    days.push({ day, orders: perDay.get(day) ?? 0 });
  }

  return {
    orders: real.length,
    confirmed,
    confirmationRate: percent(confirmed, real.length),
    shipped: shipped.length,
    deliveryRate: percent(shipped.filter((o) => o.status === 'LIVRE').length, shipped.length),
    returnRate: percent(shipped.filter((o) => o.status === 'RETOURNE').length, shipped.length),
    delivered: delivered.length,
    revenue: money(revenue),
    profit: money(profit),
    missingCost,
    topProducts: ranking(products),
    topCities: ranking(cities),
    sources: ranking(sources),
    days,
  };
}

/** Where every order stands right now, whatever the period. */
export function pipeline(rows: { status: string; city?: string | null }[]) {
  const count = (statuses: string[], filter: (city: string) => boolean = () => true) =>
    rows.filter((r) => statuses.includes(r.status) && filter(r.city ?? '')).length;
  return {
    toConfirm: count(['NOUVEAU', 'EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE']),
    confirmed: count(['CONFIRME']),
    prepared: count(['PREPARE']),
    shippedCasa: count(['EXPEDIE'], isCasa),
    shippedOutside: count(['EXPEDIE'], (c) => !isCasa(c)),
    delivered: count(['LIVRE']),
    returned: count(['RETOURNE']),
  };
}
