'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Badge, Error, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { dh, when } from '@/lib/labels';

const isCasa = (city = '') => /^(casa|casablanca|dar ?el ?beida|الدار البيضاء)$/i.test(city.trim());
const RESULT: Record<string, string> = { no_answer: 'Pas de réponse', postponed: 'Reportée', refused: 'Refusée' };

export default function Deliveries() {
  const { data, error, reload } = useData<any>('/deliveries');
  const [selected, setSelected] = useState<string[]>([]);
  const [allCities, setAllCities] = useState(false);
  const action = useAction();
  if (!data) return <Error text={error} />;

  const run = (fn: () => Promise<unknown>) => action.run(async () => { try { await fn(); } finally { await reload(); } });
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const ready = data.ready.filter((o: any) => allCities || isCasa(o.customer.city));
  const hidden = data.ready.length - ready.length;
  const name = (id: string) => data.couriers.find((c: any) => c._id === id)?.name ?? '?';

  const row = (o: any, extra?: React.ReactNode) => (
    <div key={o._id} className="flex items-center gap-3 border-b py-2 last:border-0">
      <input type="checkbox" className="h-5 w-5 accent-[#0f5132]" aria-label={`Sélectionner ${o.number}`} checked={selected.includes(o._id)} onChange={() => toggle(o._id)} />
      <Link href={`/admin/orders/${o._id}`} className="min-w-0 flex-1 text-sm">
        <p className="truncate"><b>{o.customer.name}</b> · {o.customer.city || '—'}</p>
        <p className="truncate text-stone-500">{o.number} · {o.customer.address || 'sans adresse'} · {dh(o.total)}</p>
      </Link>
      {extra}
    </div>
  );

  return (
    <>
      <h1 className="text-xl font-bold">Livreurs</h1>
      <Error text={error || action.error} />
      {data.couriers.length === 0 && <p className="card">Aucun livreur : ajoutez un compte « Livreur » dans <Link href="/admin/team" className="font-semibold text-brand underline">Équipe</Link>.</p>}

      <div className="grid gap-3 lg:grid-cols-3">
        {data.couriers.map((c: any) => (
          <div key={c._id} className="card space-y-2">
            <p className="flex justify-between"><b>{c.name}</b><span className="text-sm text-stone-500">{data.out.filter((o: any) => o.courier === c._id).length} colis en route</span></p>
            <p className="text-2xl font-bold">{dh(c.cash)}</p>
            <p className="text-sm text-stone-500">{c.cashOrders} commande(s) à encaisser{!c.active && ' · compte désactivé'}</p>
            <button className="btn w-full" disabled={action.busy || !c.cash}
              onClick={() => window.confirm(`Avez-vous reçu ${dh(c.cash)} de ${c.name} ?`) && run(() => api('/deliveries/settle', { courierId: c._id, expected: c.cash }))}>Encaisser</button>
          </div>
        ))}
      </div>

      {selected.length > 0 && (
        <select className="input sticky top-16 z-10 !border-brand lg:top-2" aria-label="Affecter à un livreur" value="" disabled={action.busy}
          onChange={(e) => e.target.value && run(async () => { await api('/deliveries/dispatch', { orderIds: selected, courierId: e.target.value }); setSelected([]); })}>
          <option value="">Remettre {selected.length} colis à…</option>
          {data.couriers.filter((c: any) => c.active).map((c: any) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="card">
          <h2 className="font-semibold">Prêtes à partir ({ready.length})</h2>
          <label className="flex gap-2 py-1 text-sm text-stone-600"><input type="checkbox" checked={allCities} onChange={(e) => { setAllCities(e.target.checked); setSelected([]); }} />Afficher aussi hors Casablanca{hidden > 0 && ` (${hidden})`}</label>
          {ready.length === 0 && <p className="py-3 text-sm text-stone-400">Aucune commande confirmée à livrer.</p>}
          {ready.map((o: any) => row(o, <Badge status={o.status} />))}
        </div>
        <div className="card">
          <h2 className="font-semibold">En tournée ({data.out.length})</h2>
          {data.out.length === 0 && <p className="py-3 text-sm text-stone-400">Aucun colis chez les livreurs.</p>}
          {data.out.map((o: any) => row(o, (
            <div className="text-right text-xs">
              <p className="font-semibold">{name(o.courier)}</p>
              {o.delivery?.result && <p className={o.delivery.result === 'refused' ? 'text-rose-600' : 'text-orange-600'}>{RESULT[o.delivery.result]}</p>}
              {o.delivery?.result === 'refused' && (
                <button className="font-semibold text-brand underline" disabled={action.busy}
                  onClick={() => window.confirm(`Le colis ${o.number} est revenu au dépôt ?`) && run(() => api(`/orders/${o._id}/status`, { status: 'RETOURNE' }))}>Retour reçu</button>
              )}
            </div>
          )))}
        </div>
      </div>

      {data.settlements.length > 0 && (
        <div className="card">
          <h2 className="mb-1 font-semibold">Derniers encaissements</h2>
          {data.settlements.map((s: any) => <p key={s._id} className="flex justify-between border-b py-1.5 text-sm last:border-0"><span>{when(s.createdAt)} · {s.courier?.name} · {s.orders.length} commande(s)</span><b>{dh(s.amount)}</b></p>)}
        </div>
      )}
    </>
  );
}
