import { describe, expect, it } from 'vitest';
import { normalizePhone } from '../src/domain/phone.js';
import { unitPriceFor, orderTotal } from '../src/domain/pricing.js';
import { stockEffect, allowedTargets } from '../src/domain/orderStatus.js';

describe('phone', () => {
  it('normalises Moroccan formats', () => {
    for (const p of ['0661234567', '+212 661-234567', '00212661234567', '212661234567', '661234567']) {
      expect(normalizePhone(p)).toBe('0661234567');
    }
  });
  it('rejects invalid numbers', () => {
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('0461234567')).toBeNull();
  });
});

describe('pricing', () => {
  const tiers = [{ qty: 500, unitPrice: 1.5 }, { qty: 50, unitPrice: 2 }];
  it('uses the highest tier reached', () => {
    expect(unitPriceFor(tiers, 10)).toBe(2);
    expect(unitPriceFor(tiers, 499)).toBe(2);
    expect(unitPriceFor(tiers, 500)).toBe(1.5);
  });
  it('computes totals without float drift', () => {
    expect(orderTotal([{ qty: 3, unitPrice: 0.1 }], 30, 5)).toBe(25.3);
  });
});

describe('workflow', () => {
  it('reserves, ships and returns stock', () => {
    expect(stockEffect('none', 'CONFIRME')).toEqual({ action: 'RESERVE', state: 'reserved' });
    expect(stockEffect('reserved', 'PREPARE').action).toBeNull();
    expect(stockEffect('reserved', 'EXPEDIE').action).toBe('OUT');
    expect(stockEffect('reserved', 'ANNULE').action).toBe('RELEASE');
    expect(stockEffect('reserved', 'REPORTE').action).toBe('RELEASE');
    expect(stockEffect('out', 'RETOURNE').action).toBe('RETURN');
  });
  it('limits agents to the confirmation stage', () => {
    expect(allowedTargets('NOUVEAU', 'agent')).toContain('CONFIRME');
    expect(allowedTargets('CONFIRME', 'agent')).toEqual([]);
    expect(allowedTargets('NOUVEAU', 'livreur')).toEqual([]);
  });
});
