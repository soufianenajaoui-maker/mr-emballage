'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LinesEditor, priceFor, type Line } from '@/components/Lines';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { SOURCE, dh } from '@/lib/labels';

export default function NewOrder() {
  const router = useRouter();
  const { data: variants = [], error: loadError } = useData<any[]>('/products/variants');
  const [f, setF] = useState({ source: 'manuel', name: '', phone: '', city: '', address: '', shippingFee: '', discount: '', paymentMethod: 'cod', note: '' });
  const [lines, setLines] = useState<Line[]>([{ variantId: '', qty: 100 }]);
  const { busy, error, run } = useAction();
  const bind = (k: keyof typeof f) => ({
    className: 'input', value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }),
  });
  const total = lines.reduce((s, l) => {
    const v = variants.find((x) => x._id === l.variantId);
    return s + (v ? priceFor(v.tiers, l.qty) * l.qty : 0);
  }, 0) + Number(f.shippingFee) - Number(f.discount);

  return (
    <form className="space-y-3 lg:max-w-3xl" onSubmit={(e) => {
      e.preventDefault();
      run(async () => {
        const o = await api('/orders', {
          source: f.source, paymentMethod: f.paymentMethod, note: f.note || undefined,
          customer: { name: f.name, phone: f.phone, city: f.city, address: f.address },
          shippingFee: Number(f.shippingFee), discount: Number(f.discount), items: lines,
        });
        router.replace(`/admin/orders/${o._id}`);
      });
    }}>
      <h1 className="text-xl font-bold">Nouvelle commande</h1>
      <div className="card space-y-3">
        <Field label="Client"><input {...bind('name')} required minLength={2} /></Field>
        <Field label="Téléphone"><input {...bind('phone')} type="tel" required /></Field>
        <Field label="Ville"><input {...bind('city')} /></Field>
        <Field label="Adresse / quartier"><input {...bind('address')} /></Field>
        <Field label="Source"><select {...bind('source')}>{['manuel', 'whatsapp'].map((s) => <option key={s} value={s}>{SOURCE[s]}</option>)}</select></Field>
      </div>
      <div className="card"><LinesEditor variants={variants} lines={lines} onChange={setLines} /></div>
      <div className="card space-y-3">
        <Field label="Frais de livraison (DH)"><input {...bind('shippingFee')} type="number" min={0} step="any" inputMode="decimal" /></Field>
        <Field label="Remise (DH)"><input {...bind('discount')} type="number" min={0} step="any" inputMode="decimal" /></Field>
        <Field label="Paiement"><select {...bind('paymentMethod')}><option value="cod">À la livraison</option><option value="virement">Virement</option></select></Field>
        <Field label="Note"><textarea {...bind('note')} rows={2} /></Field>
        <p className="text-right text-lg font-bold">Total : {dh(Math.max(0, total))}</p>
      </div>
      <Error text={error || loadError} />
      <button className="btn w-full" disabled={busy}>Créer la commande</button>
    </form>
  );
}
