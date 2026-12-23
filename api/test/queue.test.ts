import { describe, expect, it } from 'vitest';
import { callQueue, type Queued } from '../src/domain/queue.js';

const now = new Date('2027-01-10T12:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3600_000);
const order = (id: string, o: Partial<Queued>) => ({ id, status: 'NOUVEAU', attempts: 0, createdAt: ago(1), history: [], ...o });
const noAnswer = (id: string, hours: number, attempts = 1) =>
  order(id, { status: 'PAS_DE_REPONSE', attempts, history: [{ status: 'PAS_DE_REPONSE', at: ago(hours) }] });

describe('call queue', () => {
  it('puts due callbacks first, then new orders oldest first, then retries, then exhausted ones', () => {
    const list = callQueue([
      noAnswer('exhausted', 30, 3),
      noAnswer('retry', 5),
      order('newer', { createdAt: ago(1) }),
      order('older', { createdAt: ago(8) }),
      order('callback', { status: 'REPORTE', callbackAt: ago(0.5) }),
    ], now);
    expect(list.map((o) => o.id)).toEqual(['callback', 'older', 'newer', 'retry', 'exhausted']);
  });
  it('waits for the callback time and 2 hours after a missed call', () => {
    expect(callQueue([order('later', { status: 'REPORTE', callbackAt: ago(-1) }), noAnswer('just-called', 1)], now)).toEqual([]);
  });
});
