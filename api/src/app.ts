import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { errorHandler } from './http.js';
import { authRouter } from './routes/auth.js';
import { usersRouter, settingsRouter } from './routes/users.js';
import { stockRouter, auditRouter } from './routes/catalog.js';
import { productsRouter, categoriesRouter } from './routes/products.js';
import { ordersRouter } from './routes/orders.js';
import { shopRouter } from './routes/shop.js';
import { quotesRouter } from './routes/quotes.js';
import { dashboardRouter } from './routes/dashboard.js';
import { deliveriesRouter, courierRouter } from './routes/deliveries.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet(), cors({ origin: config.webOrigin, credentials: true }), express.json({ limit: '200kb' }), cookieParser());
  app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
  app.use('/api/shop', shopRouter);
  app.use('/api/quotes', quotesRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/deliveries', deliveriesRouter);
  app.use('/api/courier', courierRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/stock', stockRouter);
  app.use('/api/audit', auditRouter);
  app.use('/api/orders', ordersRouter);
  app.use(errorHandler);
  return app;
}
