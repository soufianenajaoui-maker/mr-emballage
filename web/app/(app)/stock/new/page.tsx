'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Error, Field, useAction } from '@/components/ui';
import { api } from '@/lib/api';
import { CATEGORIES } from '@/lib/labels';
import { parseTiers } from '@/lib/tiers';

const empty = { sku: '', size: '', material: '', color: '', cost: '', minStock: '', tiers: '' };
const LABELS: Record<keyof typeof empty, string> = {
  sku: 'SKU', size: 'Taille', material: 'Matière', color: 'Couleur',
  cost: 'Coût unitaire (DH)', minStock: "Seuil d'alerte", tiers: 'Paliers de vente (ex. 50:3,5 ; 100:3)',
};

export default function NewProduct() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [variants, setVariants] = useState([empty]);
  const { busy, error, run } = useAction();
  return (
    <form className="space-y-3 lg:max-w-3xl" onSubmit={(e) => {
      e.preventDefault();
      run(async () => {
        await api('/products', {
          name, category,
          variants: variants.map((v) => ({ ...v, cost: Number(v.cost), minStock: Number(v.minStock), tiers: parseTiers(v.tiers) })),
        });
        router.replace('/stock');
      });
    }}>
      <h1 className="text-xl font-bold">Nouveau produit</h1>
      <div className="card space-y-3">
        <Field label="Nom"><input className="input" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Catégorie">
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
      </div>
      {variants.map((v, i) => (
        <div key={i} className="card grid grid-cols-2 gap-2 lg:grid-cols-3">
          {(Object.keys(empty) as (keyof typeof empty)[]).map((k) => (
            <div key={k} className={k === 'tiers' ? 'col-span-2 lg:col-span-3' : ''}>
              <Field label={LABELS[k]}>
                <input className="input" required={k === 'sku' || k === 'tiers'} value={v[k]}
                  onChange={(e) => setVariants(variants.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />
              </Field>
            </div>
          ))}
        </div>
      ))}
      <button type="button" className="btn-light w-full" onClick={() => setVariants([...variants, { ...variants.at(-1)!, sku: '' }])}>+ Ajouter une variante</button>
      <Error text={error} />
      <button className="btn w-full" disabled={busy}>Enregistrer le produit</button>
      <p className="text-sm text-stone-500">Ajoutez ensuite la quantité en stock avec « Entrée » depuis la page Stock.</p>
    </form>
  );
}
