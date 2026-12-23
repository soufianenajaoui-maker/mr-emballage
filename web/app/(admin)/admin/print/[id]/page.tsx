'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { Error, useData } from '@/components/ui';
import { dh } from '@/lib/labels';

export default function DeliveryNote() {
  const { id } = useParams<{ id: string }>();
  const { user, ready } = useAuth();
  const router = useRouter();
  const { data: o, error } = useData<any>(ready && user ? `/orders/${id}` : null);
  useEffect(() => { if (ready && !user) router.replace('/admin/login'); }, [ready, user, router]);
  if (!o) return <div className="p-4"><Error text={error} /></div>;
  return (
    <main className="mx-auto min-h-dvh max-w-2xl space-y-4 bg-white p-6 text-sm">
      <div className="flex gap-2 print:hidden">
        <Link href={`/admin/orders/${id}`} className="btn-light">← Retour</Link>
        <button className="btn" onClick={() => window.print()}>Imprimer</button>
      </div>
      <header className="flex justify-between border-b pb-3">
        <div className="flex items-center gap-3"><img src="/logo.png" alt="" className="h-16 w-16" /><b className="text-xl">MR Emballage</b></div>
        <div className="text-right"><b>Bon de livraison</b><br />{o.number}<br />{new Date(o.createdAt).toLocaleDateString('fr-MA')}</div>
      </header>
      <section><b>{o.customer.name}</b><br />{o.customer.phone}<br />{[o.customer.address, o.customer.city].filter(Boolean).join(', ')}</section>
      <table className="w-full border-collapse">
        <thead><tr className="border-b text-left"><th className="py-1">Article</th><th>Qté</th><th className="text-right">Montant</th></tr></thead>
        <tbody>{o.items.map((i: any) => <tr key={i.sku} className="border-b"><td className="py-1">{i.label}<br /><span className="text-stone-500">{i.sku}</span></td><td>{i.qty}</td><td className="text-right">{dh(i.qty * i.unitPrice)}</td></tr>)}</tbody>
      </table>
      <div className="text-right">
        {o.shippingFee > 0 && <p>Livraison : {dh(o.shippingFee)}</p>}
        {o.discount > 0 && <p>Remise : −{dh(o.discount)}</p>}
        <p className="text-lg font-bold">{o.paymentMethod === 'cod' ? 'À encaisser' : 'Total (virement)'} : {dh(o.total)}</p>
      </div>
      <p className="pt-8">Signature du client :</p>
    </main>
  );
}
