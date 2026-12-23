'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { Badge, Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { SOURCE, STATUS, dh, when } from '@/lib/labels';

const AGENT_TABS = ['NOUVEAU', 'EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE'];

export default function Orders() {
  const { user } = useAuth();
  const admin = user!.role === 'admin';
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ source: '', city: '', agent: '', courier: '', from: '', to: '' });
  const filter = (k: keyof typeof filters, v: string) => { setFilters({ ...filters, [k]: v }); setPage(1); };
  const [selected, setSelected] = useState<string[]>([]);
  const query = new URLSearchParams({ page: String(page), ...(status && { status }), ...(search && { search }), ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
  const { data, error, reload } = useData<any>(`/orders?${query}`);
  const { data: users } = useData<any[]>(admin ? '/users' : null);
  const action = useAction();
  const tabs = admin ? Object.keys(STATUS) : AGENT_TABS;

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const assign = (agentId: string) => action.run(async () => {
    await api('/orders/assign', { orderIds: selected, agentId });
    setSelected([]);
    await reload();
  });

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Commandes</h1>
        {admin && <Link href="/admin/orders/import" className="btn-light">Importer</Link>}
        {admin && <Link href="/admin/orders/new" className="btn">+ Nouvelle</Link>}
      </div>
      <input className="input lg:max-w-md" type="search" placeholder="Nom, téléphone, ville, numéro…" value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-brand">Filtres{Object.values(filters).some(Boolean) && ' (actifs)'}</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-6">
          <Field label="Du"><input type="date" className="input" value={filters.from} onChange={(e) => filter('from', e.target.value)} /></Field>
          <Field label="Au"><input type="date" className="input" value={filters.to} onChange={(e) => filter('to', e.target.value)} /></Field>
          <Field label="Ville"><input className="input" value={filters.city} onChange={(e) => filter('city', e.target.value)} /></Field>
          <Field label="Source"><select className="input" value={filters.source} onChange={(e) => filter('source', e.target.value)}>
            <option value="">Toutes</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></Field>
          {admin && <Field label="Agent"><select className="input" value={filters.agent} onChange={(e) => filter('agent', e.target.value)}>
            <option value="">Tous</option>{users?.filter((u) => u.role === 'agent').map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select></Field>}
          {admin && <Field label="Livreur"><select className="input" value={filters.courier} onChange={(e) => filter('courier', e.target.value)}>
            <option value="">Tous</option>{users?.filter((u) => u.role === 'livreur').map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select></Field>}
        </div>
      </details>
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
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
        <div key={o._id} className="card flex gap-3 lg:hidden">
          {admin && (
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[#0f5132]" aria-label={`Sélectionner ${o.number}`} checked={selected.includes(o._id)}
              onChange={() => toggle(o._id)} />
          )}
          <Link href={`/admin/orders/${o._id}`} className="min-w-0 flex-1 space-y-1">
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
      {data?.orders.length > 0 && (
        <div className="hidden overflow-x-auto rounded-2xl bg-white shadow-sm lg:block">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-stone-500">
              <tr>
                {admin && <th className="w-10 p-3"><input type="checkbox" className="h-4 w-4 accent-[#0f5132]" aria-label="Tout sélectionner"
                  checked={data.orders.every((o: any) => selected.includes(o._id))}
                  onChange={(e) => setSelected(e.target.checked ? data.orders.map((o: any) => o._id) : [])} /></th>}
                {['Commande', 'Client', 'Téléphone', 'Ville', 'Articles', 'Total', 'Statut', ...(admin ? ['Agent'] : [])].map((t) => <th key={t} className="p-3 font-medium">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.orders.map((o: any) => (
                <tr key={o._id} className="border-b last:border-0 hover:bg-stone-50">
                  {admin && <td className="p-3"><input type="checkbox" className="h-4 w-4 accent-[#0f5132]" aria-label={`Sélectionner ${o.number}`}
                    checked={selected.includes(o._id)} onChange={() => toggle(o._id)} /></td>}
                  <td className="whitespace-nowrap p-3"><Link href={`/admin/orders/${o._id}`} className="font-semibold text-brand underline">{o.number}</Link><br /><span className="text-xs text-stone-500">{when(o.createdAt)}</span></td>
                  <td className="p-3">
                    <Link href={`/admin/orders/${o._id}`} className="font-medium">{o.customer.name}</Link>
                    {o.duplicateOf && <p className="text-xs font-semibold text-rose-600">Doublon possible</p>}
                    {o.callbackAt && <p className="text-xs font-semibold text-orange-600">Rappel {when(o.callbackAt)}</p>}
                  </td>
                  <td className="whitespace-nowrap p-3">{o.customer.phone}</td>
                  <td className="p-3">{o.customer.city || '—'}</td>
                  <td className="max-w-xs truncate p-3" title={o.items.map((i: any) => `${i.qty} × ${i.label}`).join(', ')}>{o.items.map((i: any) => `${i.qty} × ${i.label}`).join(', ')}</td>
                  <td className="whitespace-nowrap p-3 font-semibold">{dh(o.total)}</td>
                  <td className="p-3"><Badge status={o.status} attempts={o.attempts} /></td>
                  {admin && <td className="p-3">{o.assignedTo?.name ?? 'Non affectée'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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
