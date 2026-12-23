import type { NextFunction, Request, Response, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import { config } from './config.js';
import { User } from './models.js';
import type { Role } from './domain/orderStatus.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface AuthUser { _id: string; role: Role; name: string }
declare global {
  namespace Express { interface Request { user: AuthUser } }
}

/** Wraps async handlers so errors reach the error middleware. */
export const h = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res).catch(next); };

/** Verifies the access token and reloads the user, so disabling an account is immediate. */
export const auth = (...roles: Role[]): RequestHandler => (req, _res, next) => {
  (async () => {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    let sub: string;
    try { sub = (jwt.verify(token ?? '', config.jwtSecret) as { sub: string }).sub; }
    catch { throw new HttpError(401, 'Session expirée'); }
    const user = await User.findOne({ _id: sub, active: true });
    if (!user) throw new HttpError(401, 'Compte désactivé');
    if (roles.length && !roles.includes(user.role as Role)) throw new HttpError(403, 'Accès refusé');
    req.user = { _id: user.id, role: user.role as Role, name: user.name };
  })().then(() => next(), next);
};

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ') });
  }
  if (err?.name === 'MulterError') return res.status(400).json({ error: 'Fichier trop volumineux ou invalide' });
  if (err?.code === 11000) return res.status(409).json({ error: 'Cette valeur existe déjà (téléphone ou SKU)' });
  if (err?.name === 'CastError') return res.status(400).json({ error: 'Identifiant invalide' });
  if (err?.name === 'VersionError') return res.status(409).json({ error: 'Modifié entre-temps, rechargez' });
  if (err?.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Requête invalide' });
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
}
