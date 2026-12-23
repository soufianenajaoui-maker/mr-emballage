'use client';
import { useState } from 'react';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { ROLE, SOURCE, dh, when } from '@/lib/labels';

const blank = { _id: '', name: '', phone: '', email: '', password: '', role: 'agent', active: true, allowedSources: [] as string[], allowedProducts: [] as string[] };

export default function Team() {
  const { data: users, error, reload } = useData<any[]>('/users');
  const { data: stats } = useData<any>('/users/stats');
  const { data: products } = useData<any[]>('/products');
  const { data: settings, reload: reloadSettings } = useData<any>('/settings');
  const [form, setForm] = useState<typeof blank | null>(null);
  const action = useAction();

  const toggle = (key: 'allowedSources' | 'allowedProducts', v: string) =>
    setForm({ ...form!, [key]: form![key].includes(v) ? form![key].filter((x) => x !== v) : [...form![key], v] });

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Équipe</h1>
        <button className="btn" onClick={() => setForm(blank)}>+ Compte</button>
      </div>
      {settings && (
        <label className="card flex items-center justify-between">
          <span>Affectation automatique des commandes</span>
          <input type="checkbox" className="h-5 w-5 accent-[#0f5132]" checked={settings.autoAssign}
            onChange={(e) => action.run(async () => { await api('/settings', { autoAssign: e.target.checked }, 'PUT'); await reloadSettings(); })} />
        </label>
      )}
      <Error text={error || action.error} />
      {form && (
        <form className="card space-y-3 lg:max-w-2xl" onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            const { _id, password, name, phone, email, role, active, allowedSources, allowedProducts } = form;
            const body = { name, phone, email, role, active, allowedSources, allowedProducts };
            const data = { ...body, ...(password ? { password } : {}) };
            await api(_id ? `/users/${_id}` : '/users', data, _id ? 'PATCH' : 'POST');
            setForm(null); await reload();
          });
        }}>
          <Field label="Nom"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Téléphone"><input className="input" type="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email (pour le mot de passe oublié)"><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={form._id ? 'Nouveau mot de passe (facultatif)' : 'Mot de passe (8 caractères min.)'}>
            <input className="input" type="password" autoComplete="new-password" minLength={8} required={!form._id} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Field label="Rôle">
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          {form.role === 'agent' && (
            <div className="space-y-2 text-sm">
              <p className="text-stone-600">Sources autorisées (aucune cochée = toutes)</p>
              <div className="flex flex-wrap gap-3">
                {Object.entries(SOURCE).map(([k, v]) => <label key={k} className="flex gap-1"><input type="checkbox" checked={form.allowedSources.includes(k)} onChange={() => toggle('allowedSources', k)} />{v}</label>)}
              </div>
              <p className="text-stone-600">Produits autorisés (aucun coché = tous)</p>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {products?.map((p) => <label key={p._id} className="flex gap-2"><input type="checkbox" checked={form.allowedProducts.includes(p._id)} onChange={() => toggle('allowedProducts', p._id)} />{p.name}</label>)}
              </div>
            </div>
          )}
          <label className="flex gap-2"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />Compte actif</label>
          <div className="flex gap-2">
            <button type="button" className="btn-light flex-1" onClick={() => setForm(null)}>Annuler</button>
            <button className="btn flex-1" disabled={action.busy}>Enregistrer</button>
          </div>
        </form>
      )}
      <div className="grid gap-3 lg:grid-cols-3">
      {users?.map((u) => (
        <button key={u._id} className="card w-full text-left" onClick={() => { setForm({ ...blank, ...u, password: '' }); window.scrollTo(0, 0); }}>
          <p className="flex justify-between"><b>{u.name}</b><span className={u.active ? 'text-sm text-emerald-700' : 'text-sm text-rose-600'}>{u.active ? 'Actif' : 'Désactivé'}</span></p>
          <p className="text-sm text-stone-600">{u.phone} · {ROLE[u.role]}</p>
          {u.role === 'agent' && stats && (
            <p className="text-sm">Confirmées : <b>{stats[u._id]?.confirmed ?? 0}</b> / {stats[u._id]?.assigned ?? 0} · {stats[u._id]?.rate ?? 0} %</p>
          )}
          {u.role === 'livreur' && stats && (
            <p className="text-sm">Livrées : <b>{stats[u._id]?.delivered ?? 0}</b> · encaissé {dh(stats[u._id]?.cash ?? 0)}</p>
          )}
          <p className="text-xs text-stone-400">Dernière connexion : {u.lastLoginAt ? when(u.lastLoginAt) : 'jamais'}</p>
        </button>
      ))}
      </div>
    </>
  );
}
