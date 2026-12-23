'use client';
import Link from 'next/link';
import { useState } from 'react';
import { addToCart } from '@/lib/cart';
import { dh } from '@/lib/labels';
import { optionLabel, unitPrice, type ShopProduct } from '@/lib/shop';

export function AddToCart({ product }: { product: ShopProduct }) {
  const [variantId, setVariantId] = useState(product.variants[0].id);
  const v = product.variants.find((x) => x.id === variantId)!;
  const min = v.tiers[0].qty;
  const [qty, setQty] = useState(String(min));
  const [added, setAdded] = useState(false);
  const n = Number(qty);
  const valid = Number.isInteger(n) && n >= min && n % v.packSize === 0;

  return (
    <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); addToCart({ productId: product.id, variantId, qty: n }); setAdded(true); }}>
      <label className="block space-y-1">
        <span className="text-sm text-stone-600">Modèle</span>
        <select className="input" value={variantId} onChange={(e) => {
          const next = product.variants.find((x) => x.id === e.target.value)!;
          setVariantId(next.id); setQty(String(next.tiers[0].qty)); setAdded(false);
        }}>
          {product.variants.map((x) => <option key={x.id} value={x.id}>{optionLabel(x)}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {v.tiers.map((t) => (
          <button type="button" key={t.qty} onClick={() => { setQty(String(t.qty)); setAdded(false); }}
            className={`rounded-xl border px-3 py-2 text-left text-sm ${n === t.qty ? 'border-brand bg-brand-soft' : 'border-stone-300'}`}>
            <b>{t.qty} pièces</b><br />{dh(t.unitPrice)} / pièce
          </button>
        ))}
      </div>
      <label className="block space-y-1">
        <span className="text-sm text-stone-600">Quantité (minimum {min}{v.packSize > 1 && `, par paquets de ${v.packSize}`})</span>
        <input className="input" type="number" inputMode="numeric" min={min} step={1} required value={qty} onChange={(e) => { setQty(e.target.value); setAdded(false); }} />
      </label>
      <p className="text-2xl font-bold">{valid ? dh(unitPrice(v.tiers, n) * n) : '—'}</p>
      <p className={`text-sm font-medium ${v.inStock ? 'text-emerald-700' : 'text-orange-600'}`}>{v.inStock ? 'En stock' : 'Sur commande'} · SKU {v.sku}</p>
      <button className="btn w-full" disabled={!valid}>Ajouter au panier</button>
      {added && <p role="status" className="text-center text-sm">Ajouté. <Link href="/panier" className="font-semibold text-brand underline">Voir le panier</Link></p>}
    </form>
  );
}
