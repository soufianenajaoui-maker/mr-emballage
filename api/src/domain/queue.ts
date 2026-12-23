export const RETRY_AFTER_HOURS = 2;

export interface Queued {
  status: string;
  attempts: number;
  createdAt: Date;
  callbackAt?: Date | null;
  history: { status?: string | null; at?: Date | null }[];
}

const lastNoAnswer = (o: Queued) =>
  Math.max(0, ...o.history.filter((x) => x.status === 'PAS_DE_REPONSE').map((x) => x.at?.getTime() ?? 0));

/**
 * Orders to call now, most urgent first: due callbacks, then new orders, then retries.
 * After 3 unanswered calls an order goes last, waiting for a decision.
 */
export function callQueue<T extends Queued>(orders: T[], now = new Date()): T[] {
  const rank = (o: T): [number, number] | null => {
    if (o.status === 'REPORTE') return o.callbackAt && o.callbackAt <= now ? [0, o.callbackAt.getTime()] : null;
    if (o.status === 'PAS_DE_REPONSE') {
      const last = lastNoAnswer(o);
      if (now.getTime() - last < RETRY_AFTER_HOURS * 3600_000) return null;
      return [o.attempts >= 3 ? 3 : 2, last];
    }
    return [1, o.createdAt.getTime()];
  };
  return orders
    .map((o) => ({ o, r: rank(o) }))
    .filter((x): x is { o: T; r: [number, number] } => x.r !== null)
    .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1])
    .map((x) => x.o);
}
