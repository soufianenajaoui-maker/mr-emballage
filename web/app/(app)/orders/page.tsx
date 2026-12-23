'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { Badge, Error, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { STATUS, dh, when } from '@/lib/labels';

const AGENT_TABS = ['NOUVEAU', 'EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE'];

export default function Orders() {
  const { user } = useAuth();
  const admin = user!.role === 'admin';
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const query = new URLSearchParams({ page: String(page), ...(status && { status }), ...(search && { search }) });
  const { data, error, reload } = useData<any>(`/orders?${query}`);
  const { data: users } = useData<any[]>(admin ? '/users' : null);
  const action = useAction();
  const tabs = admin ? Object.keys(STATUS) : AGENT_TABS;

  const assign = (agentId: string) => action.run(async () => {
    await api('/orders/assign', { orderIds: selected, agentId });
    setSelected([]);
    await reload();
  });

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Commandes</h1>
        {admin && <Link href="/orders/import" className="btn-light">Importer</Link>}
        {admin && <Link href="/orders/new" className="btn">+ Nouvelle</Link>}
      </div>
      <input className="input" type="search" placeholder="Nom, téléphone, ville, numéro…" value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
        {['', ...tabs].map((s) => (
          <button key={s} onClick={() => { setStatus(s); setPage(1); }}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${status === s ? 'bg-brand text-white' : 'bg-white'}`}>
            {s ? `${STATUS[s].label} ${data?.counts[s] ?? 0}` : 'Toutes'}
          </button>
        ))}
      </div>
      <Error text={error || action.error} />
      {selected.length > 0 && (
        <select className="input" value="" onChange={(e) => e.target.value && assign(e.target.value)} disabled={action.busy}>
          <option value="">Affecter {selected.length} commande(s) à…</option>
          {users?.filter((u) => u.role === 'agent' && u.active).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
        </select>
      )}
      {data?.orders.length === 0 && <p className="py-10 text-center text-stone-500">Aucune commande.</p>}
      {data?.orders.map((o: any) => (
        <div key={o._id} className="card flex gap-3">
          {admin && (
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[#0f5132]" aria-label={`Sélectionner ${o.number}`} checked={selected.includes(o._id)}
              onChange={() => setSelected((s) => (s.includes(o._id) ? s.filter((x) => x !== o._id) : [...s, o._id]))} />
          )}
          <Link href={`/orders/${o._id}`} className="min-w-0 flex-1 space-y-1">
            <div className="flex justify-between gap-2">
              <b className="truncate">{o.customer.name}</b><Badge status={o.status} attempts={o.attempts} />
            </div>
            <div className="flex justify-between text-sm text-stone-600">
              <span>{o.customer.phone} · {o.customer.city || '—'}</span><b className="text-stone-900">{dh(o.total)}</b>
            </div>
            <div className="flex flex-wrap gap-x-2 text-xs text-stone-500">
              <span>{o.number} · {when(o.createdAt)}</span>
              {admin && <span>· {o.assignedTo?.name ?? 'Non affectée'}</span>}
              {o.duplicateOf && <span className="font-semibold text-rose-600">Doublon possible</span>}
              {o.callbackAt && <span className="font-semibold text-orange-600">Rappel {when(o.callbackAt)}</span>}
            </div>
          </Link>
        </div>
      ))}
      {data && data.pages > 1 && (
        <div className="flex items-center justify-between">
          <button className="btn-light" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
          <span className="text-sm">{page} / {data.pages}</span>
          <button className="btn-light" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Suivant</button>
        </div>
      )}
    </>
  );
}
