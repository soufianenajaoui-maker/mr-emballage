import { describe, expect, it } from 'vitest';
import { periodStats, pipeline, type StatOrder } from '../src/domain/stats.js';

const at = (day: string, time = '12:00') => new Date(`${day}T${time}:00Z`);
function order(day: string, statuses: string[], extra: Partial<StatOrder> = {}, doneOn = day): StatOrder {
  return {
    createdAt: at(day), status: statuses.at(-1) ?? 'NOUVEAU', source: 'site', total: 230, shippingFee: 30,
    customer: { city: 'casa' }, items: [{ label: 'Sac', qty: 100, unitPrice: 2, unitCost: 1.2 }],
    history: statuses.map((status) => ({ status, at: at(doneOn) })), ...extra,
  };
}
const full = ['NOUVEAU', 'CONFIRME', 'PREPARE', 'EXPEDIE'];

describe('dashboard figures', () => {
  const orders = [
    order('2027-01-05', [...full, 'LIVRE']),
    order('2027-01-05', [...full, 'RETOURNE'], { customer: { city: 'RABAT' } }),
    order('2027-01-06', ['NOUVEAU']),
    order('2027-01-06', ['NOUVEAU', 'DOUBLON']),
    order('2026-12-20', [...full, 'LIVRE'], {}, '2027-01-06'), // old order delivered now
  ];
  const s = periodStats(orders, '2027-01-05', '2027-01-07');

  it('computes rates on the orders received, duplicates excluded', () => {
    expect([s.orders, s.confirmationRate, s.deliveryRate, s.returnRate]).toEqual([3, 67, 50, 50]);
  });
  it('counts money on delivery date, without the delivery fee in the profit', () => {
    expect([s.delivered, s.revenue, s.profit]).toEqual([2, 460, 160]);
    expect(s.topProducts).toEqual([{ name: 'Sac', value: 400 }]);
  });
  it('groups city spellings and fills empty days', () => {
    expect(s.topCities).toEqual([{ name: 'Casablanca', value: 2 }, { name: 'Rabat', value: 1 }]);
    expect(s.days.map((d) => d.orders)).toEqual([2, 1, 0]);
  });
  it('splits shipped orders between Casablanca and elsewhere', () => {
    const p = pipeline([{ status: 'EXPEDIE', city: 'Casa' }, { status: 'EXPEDIE', city: 'Fès' }, { status: 'REPORTE' }]);
    expect([p.shippedCasa, p.shippedOutside, p.toConfirm]).toEqual([1, 1, 1]);
  });
});
