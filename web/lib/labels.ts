export const STATUS: Record<string, { label: string; action: string; color: string }> = {
  NOUVEAU: { label: 'Nouveau', action: 'Rouvrir', color: 'bg-blue-100 text-blue-800' },
  EN_CONFIRMATION: { label: 'En confirmation', action: 'En cours d’appel', color: 'bg-indigo-100 text-indigo-800' },
  PAS_DE_REPONSE: { label: 'Pas de réponse', action: 'Pas de réponse', color: 'bg-amber-100 text-amber-800' },
  REPORTE: { label: 'Reporté', action: 'Reporter', color: 'bg-orange-100 text-orange-800' },
  CONFIRME: { label: 'Confirmé', action: 'Confirmer', color: 'bg-emerald-100 text-emerald-800' },
  PREPARE: { label: 'Préparé', action: 'Préparé / emballé', color: 'bg-teal-100 text-teal-800' },
  EXPEDIE: { label: 'Expédié', action: 'Expédier', color: 'bg-sky-100 text-sky-800' },
  LIVRE: { label: 'Livré', action: 'Livré', color: 'bg-green-200 text-green-900' },
  RETOURNE: { label: 'Retourné', action: 'Retourné', color: 'bg-rose-100 text-rose-800' },
  ANNULE: { label: 'Annulé', action: 'Annuler', color: 'bg-stone-200 text-stone-700' },
  DOUBLON: { label: 'Doublon', action: 'Doublon', color: 'bg-stone-200 text-stone-700' },
  FAUX_NUMERO: { label: 'Faux numéro', action: 'Faux numéro', color: 'bg-stone-200 text-stone-700' },
};
export const SOURCE: Record<string, string> = { manuel: 'Manuel', whatsapp: 'WhatsApp', excel: 'Excel', site: 'Site web' };
export const ROLE: Record<string, string> = { admin: 'Admin', agent: 'Confirmation', livreur: 'Livreur', production: 'Production' };
export const CATEGORIES = ['Sachets e-commerce', 'Sacs', 'Boîtes & cartons', 'Protection & scotch', 'Carterie'];
export const dh = (n: number) => `${n.toLocaleString('fr-MA', { maximumFractionDigits: 2 })} DH`;
export const when = (d: string) => new Date(d).toLocaleString('fr-MA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
