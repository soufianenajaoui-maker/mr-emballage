'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Error, Field, useAction } from '@/components/ui';
import { api } from '@/lib/api';
import { useCart, writeCart } from '@/lib/cart';
import { dh } from '@/lib/labels';
import { optionLabel, unitPrice, type ShopProduct, type ShopSettings } from '@/lib/shop';

export default function Cart() {
  const lines = useCart();
  const [products, setProducts] = useState<ShopProduct[]>();
  const [settings, setSettings] = useState<ShopSettings>();
  const [f, setF] = useState({ name: '', phone: '', city: 'Casablanca', address: '', note: '', website: '' });
  const [done, setDone] = useState<{ number: string; total: number }>();
  const { busy, error, run } = useAction();
  useEffect(() => {
    run(async () => {
      setProducts(await api('/shop/products'));
      setSettings(await api('/shop/settings'));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) {
    return (
      <div className="card mx-auto max-w-md space-y-3 text-center">
        <h1 className="text-xl font-bold text-brand">Merci, commande reçue !</h1>
        <p>Numéro <b>{done.number}</b> · {dh(done.total)}</p>
        <p className="text-stone-600">Nous vous appelons pour la confirmer. Paiement à la livraison.</p>
        <Link href="/" className="btn">Retour au catalogue</Link>
      </div>
    );
  }
  if (!lines || !products) return <><Error text={error} /><p className="py-10 text-center text-stone-500">Chargement…</p></>;

  // Lines whose product was removed from the shop are dropped.
  const items = lines.flatMap((l) => {
    const p = products.find((x) => x.id === l.productId);
    const v = p?.variants.find((x) => x.id === l.variantId);
    return p && v ? [{ ...l, p, v }] : [];
  });
  if (!items.length) return <div className="py-10 text-center"><p className="mb-4 text-stone-500">Votre panier est vide.</p><Link href="/" className="btn">Voir le catalogue</Link></div>;

  const casa = /^casa/i.test(f.city.trim());
  const fee = casa ? settings?.feeCasa : settings?.feeOther;
  const subtotal = items.reduce((s, i) => s + unitPrice(i.v.tiers, i.qty) * i.qty, 0);
  const bind = (k: keyof typeof f) => ({ className: 'input', value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }) });
  const update = (variantId: string, qty?: number) =>
    writeCart(items.filter((i) => qty !== undefined || i.variantId !== variantId)
      .map((i) => ({ productId: i.productId, variantId: i.variantId, qty: i.variantId === variantId ? qty! : i.qty })));

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="card space-y-4">
        <h1 className="text-xl font-bold">Votre panier</h1>
        {items.map((i) => (
          <div key={i.variantId} className="space-y-1 border-b pb-3 last:border-0">
            <p className="font-semibold">{i.p.name}</p>
            <p className="text-sm text-stone-500">{optionLabel(i.v)} · minimum {i.v.tiers[0].qty}</p>
            <div className="flex items-center gap-3">
              <input className="input !w-28" type="number" min={i.v.tiers[0].qty} aria-label="Quantité" value={i.qty || ''} onChange={(e) => update(i.variantId, Number(e.target.value))} />
              <span className="flex-1 font-semibold">{dh(unitPrice(i.v.tiers, i.qty) * i.qty)}</span>
              <button type="button" className="text-sm text-rose-700" onClick={() => update(i.variantId)}>Retirer</button>
            </div>
          </div>
        ))}
        <p className="flex justify-between text-sm"><span>Livraison</span><span>{fee == null ? 'confirmée par téléphone' : dh(fee)}</span></p>
        <p className="flex justify-between text-lg font-bold"><span>Total</span><span>{dh(subtotal + (fee ?? 0))}</span></p>
      </div>
      <form className="card space-y-3" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const res = await api('/shop/orders', {
            customer: { name: f.name, phone: f.phone, city: f.city, address: f.address },
            note: f.note || undefined, website: f.website,
            items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
          });
          writeCart([]);
          setDone(res);
        });
      }}>
        <h2 className="text-lg font-bold">Livraison et paiement</h2>
        <Field label="Nom complet"><input {...bind('name')} required minLength={2} autoComplete="name" /></Field>
        <Field label="Téléphone"><input {...bind('phone')} required type="tel" autoComplete="tel" placeholder="06 00 00 00 00" /></Field>
        <Field label="Ville"><input {...bind('city')} required minLength={2} /></Field>
        <Field label="Adresse"><input {...bind('address')} required minLength={3} autoComplete="street-address" /></Field>
        <Field label="Remarque (facultatif)"><textarea {...bind('note')} rows={2} /></Field>
        <input {...bind('website')} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />
        <Error text={error} />
        <button className="btn w-full" disabled={busy}>Commander — paiement à la livraison</button>
      </form>
    </div>
  );
}
