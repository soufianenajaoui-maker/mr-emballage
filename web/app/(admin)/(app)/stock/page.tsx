'use client';
import Link from 'next/link';
import { useState } from 'react';
import { variantLabel } from '@/components/Lines';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { dh, when } from '@/lib/labels';
import { parseTiers } from '@/lib/tiers';

const TYPE: Record<string, string> = { IN: 'Entrée', RESERVE: 'Réservation', RELEASE: 'Libération', OUT: 'Sortie', RETURN: 'Retour', ADJUST: 'Correction', INVENTORY: 'Inventaire' };

export default function Stock() {
  const { data: variants, error, reload } = useData<any[]>('/products/variants');
  const { data: summary, reload: reloadSummary } = useData<any>('/stock/summary');
  const [open, setOpen] = useState('');
  const [search, setSearch] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const list = variants?.filter((v) =>
    `${variantLabel(v)} ${v.sku}`.toLowerCase().includes(search.toLowerCase()) && (!onlyLow || v.available <= v.minStock));

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Stock</h1>
        <Link href="/stock/catalogue" className="btn-light">Fiches du site</Link>
        <Link href="/stock/new" className="btn">+ Produit</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:max-w-xl">
        <div className="card"><p className="text-sm text-stone-500">Valeur du stock</p><p className="text-lg font-bold">{summary ? dh(summary.value) : '…'}</p></div>
        <button className={`card text-left ${onlyLow ? 'ring-2 ring-rose-500' : ''}`} onClick={() => setOnlyLow(!onlyLow)}>
          <p className="text-sm text-stone-500">Stock bas</p><p className="text-lg font-bold text-rose-600">{summary?.low ?? '…'}</p>
        </button>
      </div>
      <input className="input lg:max-w-md" type="search" placeholder="Produit ou SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Error text={error} />
      {list?.length === 0 && <p className="py-10 text-center text-stone-500">Aucun article.</p>}
      {list?.map((v) => (
        <div key={v._id} className="card space-y-3">
          <button className="w-full space-y-1 text-left lg:flex lg:items-center lg:justify-between lg:space-y-0" onClick={() => setOpen(open === v._id ? '' : v._id)}>
            <p className="font-semibold">{variantLabel(v)}</p>
            <p className="flex justify-between text-sm text-stone-600 lg:gap-8">
              <span>{v.sku}</span>
              <span>En stock {v.onHand} · réservé {v.reserved} · <b className={v.available <= v.minStock ? 'text-rose-600' : 'text-emerald-700'}>dispo {v.available}</b></span>
            </p>
          </button>
          {open === v._id && <Panel v={v} onDone={() => { reload(); reloadSummary(); }} />}
        </div>
      ))}
    </>
  );
}

function Panel({ v, onDone }: { v: any; onDone: () => void }) {
  const [move, setMove] = useState({ type: 'IN', qty: '', reason: '' });
  const [settings, setSettings] = useState({
    cost: String(v.cost), minStock: String(v.minStock),
    tiers: v.tiers.map((t: any) => `${t.qty}:${t.unitPrice}`).join(' ; '),
  });
  const { data: history, reload } = useData<any[]>(`/stock/movements/${v._id}`);
  const { busy, error, run } = useAction();
  const done = () => { reload(); onDone(); };
  return (
    <div className="space-y-4 border-t pt-3 lg:grid lg:grid-cols-3 lg:items-start lg:gap-6 lg:space-y-0">
      <form className="space-y-2" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await api('/stock/movements', { variantId: v._id, type: move.type, qty: Number(move.qty), reason: move.reason });
          setMove({ ...move, qty: '', reason: '' }); done();
        });
      }}>
        <select className="input" value={move.type} onChange={(e) => setMove({ ...move, type: e.target.value })}>
          <option value="IN">Entrée (achat / production)</option>
          <option value="ADJUST">Correction (+ ou −)</option>
          <option value="INVENTORY">Inventaire (quantité comptée)</option>
        </select>
        <input className="input" type="number" required placeholder="Quantité" value={move.qty} onChange={(e) => setMove({ ...move, qty: e.target.value })} />
        <input className="input" placeholder={move.type === 'IN' ? 'Référence (facultatif)' : 'Motif (obligatoire)'} required={move.type !== 'IN'} value={move.reason} onChange={(e) => setMove({ ...move, reason: e.target.value })} />
        <button className="btn w-full" disabled={busy}>Valider le mouvement</button>
      </form>
      <details open={typeof window !== 'undefined' && window.innerWidth >= 1024}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">Prix, coût et seuil</summary>
        <form className="mt-2 space-y-2" onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await api(`/products/variants/${v._id}`, { cost: Number(settings.cost), minStock: Number(settings.minStock), tiers: parseTiers(settings.tiers) }, 'PATCH');
            done();
          });
        }}>
          <Field label="Coût unitaire (DH)"><input className="input" type="number" step="any" min={0} value={settings.cost} onChange={(e) => setSettings({ ...settings, cost: e.target.value })} /></Field>
          <Field label="Seuil d'alerte"><input className="input" type="number" min={0} value={settings.minStock} onChange={(e) => setSettings({ ...settings, minStock: e.target.value })} /></Field>
          <Field label="Paliers (quantité:prix ; …)"><input className="input" value={settings.tiers} onChange={(e) => setSettings({ ...settings, tiers: e.target.value })} /></Field>
          <button className="btn-light w-full" disabled={busy}>Enregistrer</button>
        </form>
      </details>
      <Error text={error} />
      <div className="space-y-1">
        {history?.slice(0, 15).map((m) => (
          <p key={m._id} className="text-xs text-stone-500">{when(m.createdAt)} · {TYPE[m.type]} <b>{m.qty}</b> {m.order?.number ?? m.reason} · {m.by?.name}</p>
        ))}
      </div>
    </div>
  );
}
