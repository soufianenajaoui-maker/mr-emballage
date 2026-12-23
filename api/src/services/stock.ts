import type { ClientSession } from 'mongoose';
import { Variant, StockMovement, type Id } from '../models.js';
import type { StockAction } from '../domain/orderStatus.js';
import { HttpError } from '../http.js';
import { notify } from './realtime.js';

type Line = { variant: Id; qty: number; sku?: string | null };

/** Applies an order's stock action inside the caller's transaction. */
export async function moveOrderStock(
  action: Exclude<StockAction, null>, lines: Line[], order: Id, by: Id, session: ClientSession,
) {
  for (const l of lines) {
    const inc = {
      RESERVE: { reserved: l.qty },
      RELEASE: { reserved: -l.qty },
      OUT: { reserved: -l.qty, onHand: -l.qty },
      RETURN: { onHand: l.qty },
    }[action];
    // Reserving beyond stock is allowed (shortage is flagged); shipping missing stock is not.
    const filter = action === 'OUT' ? { _id: l.variant, onHand: { $gte: l.qty } } : { _id: l.variant };
    const res = await Variant.updateOne(filter, { $inc: inc }, { session });
    if (!res.matchedCount) throw new HttpError(409, `Stock insuffisant pour ${l.sku ?? 'un article'}`);
    await StockMovement.create([{ variant: l.variant, type: action, qty: l.qty, order, by }], { session });
  }
}

export async function checkLowStock(variantIds: Id[]) {
  const low = await Variant.find({
    _id: { $in: variantIds }, active: true,
    $expr: { $lte: [{ $subtract: ['$onHand', '$reserved'] }, '$minStock'] },
  }).select('sku');
  for (const v of low) notify('stock:low', { variantId: v.id, sku: v.sku });
}

/** Manual movements: reception, correction, or inventory count (qty = counted quantity). */
export async function manualMovement(
  variantId: string, type: 'IN' | 'ADJUST' | 'INVENTORY', qty: number, reason: string, by: Id,
) {
  const current = await Variant.findById(variantId);
  if (!current) throw new HttpError(404, 'Variante introuvable');
  const delta = type === 'INVENTORY' ? qty - current.onHand : qty;
  // Conditional update: stock never goes negative, and an inventory count cannot overwrite a concurrent move.
  const filter = type === 'INVENTORY'
    ? { _id: variantId, onHand: current.onHand }
    : { _id: variantId, onHand: { $gte: -delta } };
  const updated = await Variant.findOneAndUpdate(filter, { $inc: { onHand: delta } }, { returnDocument: 'after' });
  if (!updated) throw new HttpError(409, type === 'INVENTORY' ? 'Le stock a changé, recommencez' : 'Stock insuffisant');
  await StockMovement.create({ variant: variantId, type, qty: delta, reason, by });
  await checkLowStock([variantId]);
  return updated;
}
