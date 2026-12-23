'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Error, useAction } from '@/components/ui';
import { api } from '@/lib/api';
import { SOURCE, dh, when } from '@/lib/labels';

const REASONS = ['Prix trop cher', 'A changé d’avis', 'Commandé par erreur', 'Délai trop long', 'Déjà acheté ailleurs'];

/** "2026-12-24T10:00", the value of a datetime-local input, in the device's time zone. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const inHours = (h: number) => local(new Date(Date.now() + h * 3600_000));
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return local(d); };

export default function Confirmation() {
  const [data, setData] = useState<any>();
  const [ask, setAsk] = useState<'REPORTE' | 'ANNULE' | null>(null);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const skipped = useRef<string[]>([]);
  const showing = useRef(false);
  const { busy, error, run } = useAction();

  const next = useCallback(async () => {
    const res = await api(`/orders/queue?skip=${skipped.current.join(',')}`);
    showing.current = Boolean(res.order);
    setData(res); setAsk(null); setValue(''); setNote('');
  }, []);

  // A live update never replaces the order being called; it only fills an empty screen.
  useEffect(() => {
    run(next);
    const refill = () => { if (!showing.current) run(next); };
    window.addEventListener('data-changed', refill);
    const timer = setInterval(refill, 60_000); // callbacks become due with time
    return () => { window.removeEventListener('data-changed', refill); clearInterval(timer); };
  }, [next]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Error text={error} />;
  const o = data.order;

  const act = (status: string, extra: object = {}) => run(async () => {
    try {
      await api(`/orders/${o._id}/status`, { status, note: note || undefined, ...extra });
    } catch (e) {
      await next(); // someone else may have handled it
      throw e;
    }
    await next();
  });

  const header = (
    <div className="flex items-center justify-between">
      <h1 className="text-xl font-bold">Confirmation</h1>
      <p className="text-sm text-stone-500"><b className="text-stone-900">{data.due}</b> à appeler · {data.waiting} en attente</p>
    </div>
  );

  if (!o) {
    return (
      <>
        {header}
        <Error text={error} />
        <div className="card space-y-3 py-10 text-center">
          <p className="font-semibold">Aucune commande à appeler pour le moment 👍</p>
          {skipped.current.length > 0 && <button className="btn" onClick={() => { skipped.current = []; run(next); }}>Revoir les commandes passées</button>}
        </div>
      </>
    );
  }

  const phone = o.customer.phone;
  const message = `Bonjour ${o.customer.name}, c’est MR Emballage au sujet de votre commande ${o.number} (${dh(o.total)}).`;

  return (
    <div className="space-y-3 lg:max-w-3xl">
      {header}
      <div className="card space-y-3">
        <div className="flex items-center justify-between text-sm text-stone-500">
          <span>{o.number} · {when(o.createdAt)} · {SOURCE[o.source]}</span><Badge status={o.status} attempts={o.attempts} />
        </div>
        <div>
          <p className="text-2xl font-bold">{o.customer.name}</p>
          <p className="text-stone-600">{[o.customer.city, o.customer.address].filter(Boolean).join(' · ') || 'Adresse non renseignée'}</p>
          {data.client.orders > 0 && (
            <p className={`text-sm font-semibold ${data.client.returned ? 'text-rose-600' : 'text-emerald-700'}`}>
              Déjà client : {data.client.orders} commande(s), {data.client.delivered} livrée(s), {data.client.returned} retour(s)
            </p>
          )}
          {o.duplicateOf && <Link href={`/admin/orders/${o.duplicateOf._id}`} className="text-sm font-semibold text-rose-600 underline">Doublon possible de {o.duplicateOf.number}</Link>}
          {o.status === 'PAS_DE_REPONSE' && o.attempts >= 3 && <p className="text-sm font-semibold text-rose-600">3 appels sans réponse : annulez ou reportez.</p>}
          {o.status === 'REPORTE' && o.callbackAt && <p className="text-sm font-semibold text-orange-600">Rappel prévu {when(o.callbackAt)}</p>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a className="btn !py-4 text-lg" href={`tel:${phone}`}>📞 Appeler</a>
          <a className="btn-light !py-4 text-lg" href={`https://wa.me/212${phone.slice(1)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
        <p className="text-center text-lg font-semibold tracking-wide">{phone}</p>
      </div>

      <div className="card space-y-2">
        {o.items.map((i: any) => (
          <p key={i.sku} className="flex justify-between gap-3 text-sm"><span>{i.qty} × {i.label}</span><b className="whitespace-nowrap">{dh(i.qty * i.unitPrice)}</b></p>
        ))}
        <p className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total{o.shippingFee > 0 && <span className="text-sm font-normal text-stone-500"> dont livraison {dh(o.shippingFee)}</span>}</span><span>{dh(o.total)}</span></p>
        <Link href={`/admin/orders/${o._id}`} className="text-sm font-semibold text-brand">Modifier le client ou les articles →</Link>
        {o.notes.map((n: any, i: number) => <p key={i} className="rounded-xl bg-amber-50 p-2 text-sm">{n.text} <span className="text-stone-400">— {n.by?.name ?? 'Client (site)'}</span></p>)}
      </div>

      <Error text={error} />
      <div className="card space-y-3">
        <input className="input" placeholder="Note sur l’appel (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn w-full !py-4 text-lg" disabled={busy} onClick={() => act('CONFIRME')}>✓ Confirmé</button>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <button className="btn-light !px-2" disabled={busy} onClick={() => act('PAS_DE_REPONSE')}>Pas de réponse</button>
          <button className="btn-light !px-2" disabled={busy} onClick={() => { setAsk('REPORTE'); setValue(tomorrow()); }}>Reporté</button>
          <button className="btn-light !px-2" disabled={busy} onClick={() => { setAsk('ANNULE'); setValue(''); }}>Annulé</button>
        </div>
        {ask === 'REPORTE' && (
          <form className="space-y-2 border-t pt-3" onSubmit={(e) => { e.preventDefault(); act('REPORTE', { callbackAt: new Date(value).toISOString() }); }}>
            <div className="flex gap-2">
              <button type="button" className="btn-light flex-1" onClick={() => setValue(inHours(2))}>Dans 2 h</button>
              <button type="button" className="btn-light flex-1" onClick={() => setValue(tomorrow())}>Demain 10 h</button>
            </div>
            <input className="input" type="datetime-local" aria-label="Rappeler le" required value={value} onChange={(e) => setValue(e.target.value)} />
            <button className="btn w-full" disabled={busy}>Valider le report</button>
          </form>
        )}
        {ask === 'ANNULE' && (
          <form className="space-y-2 border-t pt-3" onSubmit={(e) => { e.preventDefault(); act('ANNULE', { reason: value }); }}>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => <button type="button" key={r} className={`rounded-full border px-3 py-1.5 text-sm ${value === r ? 'border-brand bg-brand-soft' : 'border-stone-300'}`} onClick={() => setValue(r)}>{r}</button>)}
            </div>
            <input className="input" aria-label="Motif" placeholder="Motif (obligatoire)" required value={value} onChange={(e) => setValue(e.target.value)} />
            <button className="btn w-full" disabled={busy}>Valider l’annulation</button>
          </form>
        )}
        <div className="flex justify-between text-sm">
          <button className="text-stone-500 underline" disabled={busy} onClick={() => act('DOUBLON')}>Doublon</button>
          <button className="text-stone-500 underline" disabled={busy} onClick={() => act('FAUX_NUMERO')}>Faux numéro</button>
          <button className="font-semibold text-brand" disabled={busy} onClick={() => { skipped.current.push(o._id); run(next); }}>Passer →</button>
        </div>
      </div>
    </div>
  );
}
