'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { CATEGORIES } from '@/lib/labels';

export default function ShopContent() {
  const { data, error, reload } = useData<any[]>('/products');
  return (
    <>
      <div className="flex items-center gap-2">
        <Link href="/stock" className="btn-light !px-3">←</Link>
        <h1 className="text-xl font-bold">Fiches produits du site</h1>
      </div>
      <Error text={error} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {data?.map((p) => <Sheet key={p._id} p={p} onDone={reload} />)}
      </div>
    </>
  );
}

function Sheet({ p, onDone }: { p: any; onDone: () => void }) {
  const [f, setF] = useState({ name: p.name, category: p.category, description: p.description ?? '', active: p.active });
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <form className="card space-y-3" onSubmit={(e) => {
      e.preventDefault();
      run(async () => { await api(`/products/${p._id}`, f, 'PATCH'); setSaved(true); onDone(); });
    }} onChange={() => setSaved(false)}>
      <div className="flex gap-3">
        {p.image ? <img src={`/api/shop/images/${p.image}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
          : <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-stone-100 text-xs text-stone-400">Sans photo</div>}
        <label className="flex-1 text-sm">Photo (2 Mo max)
          <input type="file" accept="image/png,image/jpeg,image/webp" className="mt-1 block w-full" disabled={busy} onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const form = new FormData();
            form.append('image', file);
            run(async () => { await api(`/products/${p._id}/image`, form); onDone(); });
          }} />
        </label>
      </div>
      <Field label="Nom"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Catégorie"><select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Description"><textarea className="input" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <label className="flex gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Visible sur le site</label>
      <Error text={error} />
      <button className="btn w-full" disabled={busy}>{saved ? 'Enregistré' : 'Enregistrer'}</button>
    </form>
  );
}
