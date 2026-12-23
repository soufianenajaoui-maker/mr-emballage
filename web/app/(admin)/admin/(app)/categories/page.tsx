'use client';
import { useState } from 'react';
import { Error, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';

export default function Categories() {
  const { data, error, reload } = useData<any[]>('/categories');
  const [name, setName] = useState('');
  const action = useAction();
  const run = (fn: () => Promise<unknown>) => action.run(async () => { await fn(); await reload(); });
  return (
    <div className="space-y-3 lg:max-w-xl">
      <h1 className="text-xl font-bold">Catégories</h1>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/categories', { name }); setName(''); }); }}>
        <input className="input" placeholder="Nouvelle catégorie" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={action.busy}>Ajouter</button>
      </form>
      <Error text={error || action.error} />
      {data?.map((c) => (
        <div key={c._id} className="card flex items-center gap-3">
          <p className="flex-1"><b>{c.name}</b><br /><span className="text-sm text-stone-500">{c.products} produit(s)</span></p>
          <button className="btn-light" onClick={() => {
            const next = window.prompt('Nouveau nom', c.name);
            if (next && next !== c.name) run(() => api(`/categories/${c._id}`, { name: next }, 'PATCH'));
          }}>Renommer</button>
          <button className="text-sm text-rose-700 disabled:opacity-30" disabled={c.products > 0}
            onClick={() => window.confirm(`Supprimer « ${c.name} » ?`) && run(() => api(`/categories/${c._id}`, undefined, 'DELETE'))}>Supprimer</button>
        </div>
      ))}
    </div>
  );
}
