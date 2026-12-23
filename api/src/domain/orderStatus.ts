export const STATUSES = [
  'NOUVEAU', 'EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE', 'CONFIRME', 'PREPARE',
  'EXPEDIE', 'LIVRE', 'RETOURNE', 'ANNULE', 'DOUBLON', 'FAUX_NUMERO',
] as const;
export type Status = (typeof STATUSES)[number];

/** Statuses a confirmation agent works on. */
export const CONFIRMATION: Status[] = ['NOUVEAU', 'EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE'];
export const DEAD: Status[] = ['ANNULE', 'DOUBLON', 'FAUX_NUMERO'];

const FROM_CONFIRMATION: Status[] = ['EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE', 'CONFIRME', ...DEAD];

export const TRANSITIONS: Record<Status, Status[]> = {
  NOUVEAU: FROM_CONFIRMATION,
  EN_CONFIRMATION: FROM_CONFIRMATION,
  PAS_DE_REPONSE: FROM_CONFIRMATION,
  REPORTE: FROM_CONFIRMATION,
  CONFIRME: ['PREPARE', 'REPORTE', 'ANNULE'],
  PREPARE: ['EXPEDIE', 'ANNULE'],
  EXPEDIE: ['LIVRE', 'RETOURNE'],
  LIVRE: ['RETOURNE'],
  RETOURNE: [],
  ANNULE: ['NOUVEAU'],
  DOUBLON: ['NOUVEAU'],
  FAUX_NUMERO: ['NOUVEAU'],
};

export type Role = 'admin' | 'agent' | 'livreur' | 'production';

export function allowedTargets(from: Status, role: Role): Status[] {
  if (role === 'admin') return TRANSITIONS[from];
  if (role === 'agent' && CONFIRMATION.includes(from)) return TRANSITIONS[from];
  return [];
}

export type StockState = 'none' | 'reserved' | 'out' | 'returned';
export type StockAction = 'RESERVE' | 'RELEASE' | 'OUT' | 'RETURN' | null;

/** What happens to stock when an order in `state` moves to status `to`. */
export function stockEffect(state: StockState, to: Status): { action: StockAction; state: StockState } {
  if (state === 'none' && (to === 'CONFIRME' || to === 'PREPARE')) return { action: 'RESERVE', state: 'reserved' };
  if (state === 'reserved') {
    if (to === 'EXPEDIE') return { action: 'OUT', state: 'out' };
    if (DEAD.includes(to) || CONFIRMATION.includes(to)) return { action: 'RELEASE', state: 'none' };
  }
  if (state === 'out' && to === 'RETOURNE') return { action: 'RETURN', state: 'returned' };
  return { action: null, state };
}
