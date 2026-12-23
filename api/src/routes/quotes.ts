import { Router } from 'express';
import { z } from 'zod';
import { Quote, QUOTE_STATUSES } from '../models.js';
import { auth, h, HttpError } from '../http.js';
import { sendFile } from '../services/files.js';

export const quotesRouter = Router();
quotesRouter.use(auth('admin'));

quotesRouter.get('/', h(async (_req, res) => { res.json(await Quote.find().sort({ createdAt: -1 }).limit(200)); }));

quotesRouter.patch('/:id', h(async (req, res) => {
  const body = z.object({ status: z.enum(QUOTE_STATUSES) }).parse(req.body);
  const quote = await Quote.findByIdAndUpdate(req.params.id, body, { returnDocument: 'after' });
  if (!quote) throw new HttpError(404, 'Devis introuvable');
  res.json(quote);
}));

quotesRouter.get('/:id/logo', h(async (req, res) => {
  const quote = await Quote.findById(req.params.id);
  if (!quote?.logo?.id) throw new HttpError(404, 'Aucun fichier');
  await sendFile(res, String(quote.logo.id), 'logo');
}));
