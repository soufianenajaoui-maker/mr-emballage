'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { shrinkImage } from '@/lib/image';

interface Row { _id?: string; sku: string; size: string; material: string; color: string; packSize: string; cost: string; minStock: string; initialStock: string; active: boolean; tiers: { qty: string; unitPrice: string }[] }

const emptyRow: Row = { sku: '', size: '', material: '', color: '', packSize: '1', cost: '', minStock: '', initialStock: '', active: true, tiers: [{ qty: '100', unitPrice: '' }] };
const emptyProduct = { name: '', category: '', description: '', active: true, slug: '', seoTitle: '', seoDescription: '', customizable: false, printColorsMax: '2', clichePrice: '', productionDays: '' };
const num = (v: string) => Number(v.replace(',', '.'));

const toRow = (v: any): Row => ({
  _id: v._id, sku: v.sku, size: v.size, material: v.material, color: v.color, packSize: String(v.packSize ?? 1),
  cost: String(v.cost), minStock: String(v.minStock), initialStock: '', active: v.active,
  tiers: v.tiers.map((t: any) => ({ qty: String(t.qty), unitPrice: String(t.unitPrice) })),
});

/** The form is filled once from the server, so live updates never overwrite what is being typed. */
export function ProductEditor({ id }: { id: string | null }) {
  const router = useRouter();
  const { data: categories } = useData<any[]>('/categories');
  const [f, setF] = useState(emptyProduct);
  const [rows, setRows] = useState<Row[]>([emptyRow]);
  const [images, setImages] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [dragged, setDragged] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(!id);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    const p = await api(`/products/${id}`);
    setF({
      name: p.name, category: p.category, description: p.description, active: p.active, slug: p.slug ?? '',
      seoTitle: p.seoTitle, seoDescription: p.seoDescription, customizable: p.customizable,
      printColorsMax: String(p.printColorsMax), clichePrice: String(p.clichePrice), productionDays: String(p.productionDays),
    });
    setRows(p.variants.map(toRow));
    setImages(p.images);
    setLoaded(true);
  }, [id]);
  useEffect(() => { if (id) run(load); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const category = f.category || categories?.[0]?.name || '';
  const bind = (k: keyof typeof emptyProduct) => ({
    className: 'input', value: f[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }),
  });
  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length) return;
    const next = [...images];
    next.splice(to, 0, ...next.splice(from, 1));
    setImages(next);
  };

  const variantBody = (r: Row) => ({
    sku: r.sku, size: r.size, material: r.material, color: r.color, packSize: num(r.packSize) || 1,
    cost: num(r.cost), minStock: num(r.minStock),
    tiers: r.tiers.filter((t) => t.qty && t.unitPrice !== '').map((t) => ({ qty: num(t.qty), unitPrice: num(t.unitPrice) })),
  });

  const upload = async (productId: string) => {
    for (const file of files) {
      const form = new FormData();
      form.append('image', await shrinkImage(file), 'photo.jpg');
      await api(`/products/${productId}/images`, form);
    }
    setFiles([]);
  };

  const save = () => run(async () => {
    const body = {
      name: f.name, category, description: f.description, active: f.active, slug: f.slug,
      seoTitle: f.seoTitle, seoDescription: f.seoDescription, customizable: f.customizable,
      printColorsMax: num(f.printColorsMax) || 1, clichePrice: num(f.clichePrice), productionDays: num(f.productionDays),
    };
    if (!id) {
      const product = await api('/products', { ...body, variants: rows.map((r) => ({ ...variantBody(r), initialStock: num(r.initialStock) })) });
      await upload(product._id);
      router.replace(`/admin/products/${product._id}`);
      return;
    }
    await api(`/products/${id}`, { ...body, images }, 'PATCH');
    for (const r of rows) {
      if (r._id) await api(`/products/variants/${r._id}`, { ...variantBody(r), active: r.active }, 'PATCH');
      else {
        const v = await api(`/products/${id}/variants`, { ...variantBody(r), initialStock: num(r.initialStock) });
        r._id = v._id; // a retry after a later failure updates it instead of creating it twice
      }
    }
    await upload(id);
    await load();
    setSaved(true);
  });

  if (!loaded) return <Error text={error} />;
  const input = (i: number, k: 'sku' | 'size' | 'material' | 'color' | 'packSize' | 'cost' | 'minStock' | 'initialStock', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}><input className="input" value={rows[i][k]} onChange={(e) => setRow(i, { [k]: e.target.value })} {...props} /></Field>
  );
  const numeric = { type: 'number', min: 0, step: 'any', inputMode: 'decimal' as const };

  return (
    <form className="space-y-3 lg:space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }} onChange={() => setSaved(false)}>
      <div className="flex items-center gap-2">
        <Link href="/admin/products" className="btn-light !px-3">←</Link>
        <h1 className="flex-1 truncate text-xl font-bold">{id ? f.name : 'Nouveau produit'}</h1>
        <button className="btn" disabled={busy}>{busy ? 'Enregistrement…' : saved ? 'Enregistré ✓' : 'Enregistrer'}</button>
      </div>
      <Error text={error} />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-4">
        <div className="space-y-3">
          <div className="card space-y-3">
            <Field label="Nom"><input {...bind('name')} required minLength={2} /></Field>
            <Field label="Description"><textarea {...bind('description')} rows={4} /></Field>
            <Field label="Catégorie"><select {...bind('category')} value={category}>{categories?.map((c) => <option key={c._id}>{c.name}</option>)}</select></Field>
            <label className="flex gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Actif (visible sur le site)</label>
          </div>

          <div className="card space-y-3">
            <h2 className="font-semibold">Photos <span className="text-sm font-normal text-stone-500">— la première est la principale, glissez pour ordonner</span></h2>
            <div className="flex flex-wrap gap-2">
              {images.map((img, i) => (
                <div key={img} draggable onDragStart={() => setDragged(i)} onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); if (dragged !== null) { move(dragged, i); setSaved(false); } setDragged(null); }} className="space-y-1">
                  <img src={`/api/shop/images/${img}`} alt={`Photo ${i + 1}`} className="h-24 w-24 cursor-move rounded-xl object-cover" />
                  <div className="flex justify-between px-1 text-sm">
                    <button type="button" aria-label="Déplacer avant" onClick={() => move(i, i - 1)}>←</button>
                    <button type="button" className="text-rose-700" aria-label="Retirer la photo" onClick={() => setImages(images.filter((x) => x !== img))}>✕</button>
                    <button type="button" aria-label="Déplacer après" onClick={() => move(i, i + 1)}>→</button>
                  </div>
                </div>
              ))}
            </div>
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
            {files.length > 0 && <p className="text-sm text-stone-500">{files.length} photo(s) seront envoyées à l’enregistrement.</p>}
          </div>

          {rows.map((r, i) => (
            <div key={r._id ?? `new-${i}`} className="card space-y-3">
              <div className="flex justify-between">
                <h2 className="font-semibold">Variante {i + 1}</h2>
                {rows.length > 1 && (
                  <button type="button" className="text-sm text-rose-700" onClick={() => {
                    if (!r._id) return setRows(rows.filter((_, j) => j !== i));
                    if (window.confirm(`Supprimer la variante ${r.sku} ?`)) run(async () => { await api(`/products/variants/${r._id}`, undefined, 'DELETE'); setRows(rows.filter((_, j) => j !== i)); });
                  }}>Supprimer</button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
                {input(i, 'sku', 'SKU', { required: true, minLength: 2 })}
                {input(i, 'size', 'Taille')}
                {input(i, 'material', 'Matière')}
                {input(i, 'color', 'Couleur')}
                {input(i, 'packSize', 'Pièces par paquet', { ...numeric, min: 1, step: 1 })}
                {input(i, 'cost', 'Coût par pièce (DH)', numeric)}
                {input(i, 'minStock', "Seuil d'alerte", { ...numeric, step: 1 })}
                {!r._id && input(i, 'initialStock', 'Stock initial (pièces)', { ...numeric, step: 1 })}
              </div>
              <div className="space-y-2">
                <p className="text-sm text-stone-600">Prix selon la quantité</p>
                {r.tiers.map((t, k) => (
                  <div key={k} className="flex items-center gap-2">
                    <input className="input" aria-label="À partir de (pièces)" placeholder="Quantité" type="number" min={1} required value={t.qty}
                      onChange={(e) => setRow(i, { tiers: r.tiers.map((x, j) => (j === k ? { ...x, qty: e.target.value } : x)) })} />
                    <input className="input" aria-label="Prix par pièce (DH)" placeholder="DH / pièce" type="number" min={0} step="any" required value={t.unitPrice}
                      onChange={(e) => setRow(i, { tiers: r.tiers.map((x, j) => (j === k ? { ...x, unitPrice: e.target.value } : x)) })} />
                    <button type="button" className="px-2 text-rose-700 disabled:opacity-30" aria-label="Retirer ce palier" disabled={r.tiers.length === 1}
                      onClick={() => setRow(i, { tiers: r.tiers.filter((_, j) => j !== k) })}>✕</button>
                  </div>
                ))}
                <button type="button" className="text-sm font-semibold text-brand" onClick={() => setRow(i, { tiers: [...r.tiers, { qty: '', unitPrice: '' }] })}>+ Palier</button>
              </div>
              {r._id && <label className="flex gap-2 text-sm"><input type="checkbox" checked={r.active} onChange={(e) => setRow(i, { active: e.target.checked })} />Variante en vente</label>}
            </div>
          ))}
          <button type="button" className="btn-light w-full" onClick={() => setRows([...rows, { ...rows[rows.length - 1], _id: undefined, sku: '', initialStock: '', active: true }])}>+ Ajouter une variante</button>
        </div>

        <div className="space-y-3">
          <div className="card space-y-3">
            <h2 className="font-semibold">Impression</h2>
            <select className="input" aria-label="Type" value={f.customizable ? '1' : ''} onChange={(e) => setF({ ...f, customizable: e.target.value === '1' })}>
              <option value="">Vierge (sans impression)</option>
              <option value="1">Personnalisable</option>
            </select>
            {f.customizable && (
              <>
                <Field label="Couleurs d’impression (max)"><input {...bind('printColorsMax')} type="number" min={1} max={6} /></Field>
                <Field label="Prix du cliché (DH)"><input {...bind('clichePrice')} {...numeric} /></Field>
                <Field label="Délai de production (jours)"><input {...bind('productionDays')} type="number" min={0} /></Field>
              </>
            )}
          </div>
          <div className="card space-y-3">
            <h2 className="font-semibold">Référencement (SEO)</h2>
            <Field label="Titre (70 caractères max)"><input {...bind('seoTitle')} maxLength={70} placeholder={f.name} /></Field>
            <Field label="Description (170 max)"><textarea {...bind('seoDescription')} rows={3} maxLength={170} /></Field>
            <Field label="Lien : /produit/…"><input {...bind('slug')} maxLength={80} placeholder="généré depuis le nom" /></Field>
          </div>
          {id && (
            <button type="button" className="w-full text-sm font-semibold text-rose-700" onClick={() => window.confirm(`Supprimer « ${f.name} » ?`)
              && run(async () => { await api(`/products/${id}`, undefined, 'DELETE'); router.replace('/admin/products'); })}>Supprimer le produit</button>
          )}
        </div>
      </div>
    </form>
  );
}
