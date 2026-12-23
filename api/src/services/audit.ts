import { AuditLog, type Id } from '../models.js';

export const audit = (by: Id, action: string, target: string, details?: unknown) =>
  AuditLog.create({ by, action, target, details });
