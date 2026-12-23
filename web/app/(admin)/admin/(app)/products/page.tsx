'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Error, useData } from '@/components/ui';
import { dh } from '@/lib/labels';

export default function Products() {
  const { data, error } = useData<any[]>('/products');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const list = data?.filter((p) => (!category || p.category === category)
    && `${p.name} ${p.variants.map((v: any) => v.sku).join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Produits</h1>
        <Link href="/admin/products/new" className="btn">+ Produit</Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:max-w-2xl">
        <input className="input" type="search" placeholder="Nom ou SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Toutes les catégories</option>
          {[...new Set(data?.map((p) => p.category))].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <Error text={error} />
      {list?.length === 0 && <p className="py-10 text-center text-stone-500">Aucun produit.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {list?.map((p) => {
          const prices = p.variants.flatMap((v: any) => v.tiers.map((t: any) => t.unitPrice));
          const stock = p.variants.reduce((s: number, v: any) => s + v.onHand - v.reserved, 0);
          return (
            <Link key={p._id} href={`/admin/products/${p._id}`} className="card flex gap-3">
              {p.images[0]
                ? <img src={`/api/shop/images/${p.images[0]}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
                : <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-xs text-stone-400">Sans photo</div>}
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate text-base font-semibold">{p.name}</p>
                <p className="text-stone-500">{p.category} · {p.variants.length} variante(s){p.customizable && ' · Personnalisable'}</p>
                <p>{prices.length > 0 && <>dès <b>{dh(Math.min(...prices))}</b> · </>}dispo {stock}</p>
                <p className={p.active ? 'text-emerald-700' : 'text-rose-600'}>{p.active ? 'Actif' : 'Inactif'}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
