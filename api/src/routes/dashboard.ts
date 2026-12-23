import { Router } from 'express';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { Order } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { dayKey, periodStats, pipeline } from '../domain/stats.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A period of at most one year; a margin of one day absorbs the time zone. */
function period(query: unknown) {
  const q = z.object({ from: day, to: day }).parse(query);
  const start = new Date(new Date(`${q.from}T00:00:00Z`).getTime() - 86_400_000);
  const length = new Date(`${q.to}T00:00:00Z`).getTime() - new Date(`${q.from}T00:00:00Z`).getTime();
  if (!(length >= 0 && length <= 366 * 86_400_000)) throw new HttpError(400, 'Période invalide (un an maximum)');
  return { ...q, start };
}

export const dashboardRouter = Router();
dashboardRouter.use(auth('admin'));

dashboardRouter.get('/', h(async (req, res) => {
  const { from, to, start } = period(req.query);
  const [orders, current] = await Promise.all([
    Order.find({ $or: [{ createdAt: { $gte: start } }, { 'history.at': { $gte: start } }] })
      .select('createdAt status source total shippingFee customer.city items history').lean<any[]>(),
    Order.aggregate([{ $project: { _id: 0, status: 1, city: '$customer.city' } }]),
  ]);
  res.json({ ...periodStats(orders, from, to), pipeline: pipeline(current) });
}));

dashboardRouter.get('/export', h(async (req, res) => {
  const { from, to, start } = period(req.query);
  const orders = (await Order.find({ createdAt: { $gte: start } }).sort({ createdAt: 1 }).populate<{ assignedTo: { name: string } | null }>('assignedTo', 'name'))
    .filter((o) => { const k = dayKey((o as any).createdAt); return k >= from && k <= to; });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Commandes');
  ws.addRow(['Numéro', 'Date', 'Statut', 'Source', 'Client', 'Téléphone', 'Ville', 'Adresse', 'Articles', 'Livraison', 'Remise', 'Total', 'Paiement', 'Agent']);
  for (const o of orders) {
    // Cells are written as values, never as formulas.
    ws.addRow([o.number, dayKey((o as any).createdAt), o.status, o.source, o.customer!.name, o.customer!.phone, o.customer!.city, o.customer!.address,
      o.items.map((i) => `${i.qty} x ${i.label}`).join(' | '), o.shippingFee, o.discount, o.total, o.paymentMethod, o.assignedTo?.name ?? '']);
  }
  ws.columns.forEach((c) => { c.width = 18; });
  ws.getRow(1).font = { bold: true };
  res.attachment(`commandes-${from}-${to}.xlsx`);
  await wb.xlsx.write(res);
  res.end();
}));
