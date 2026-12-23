'use client';
import { useState } from 'react';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';
import { dh } from '@/lib/labels';

const tomorrow = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date(Date.now() + 86_400_000));

export default function Round() {
  const { data, error, reload } = useData<any>('/courier');
  if (!data) return <Error text={error} />;
  return (
    <div className="space-y-3 lg:max-w-2xl">
      <h1 className="text-xl font-bold">Ma tournée</h1>
      <div className="card flex items-center justify-between">
        <span className="text-sm text-stone-500">Argent à remettre</span><b className="text-2xl">{dh(data.cash)}</b>
      </div>
      <Error text={error} />
      <h2 className="font-semibold">À livrer ({data.today.length})</h2>
      {data.today.length === 0 && <p className="card text-center text-stone-500">Rien à livrer pour le moment.</p>}
      {data.today.map((o: any) => <Parcel key={o._id} o={o} reload={reload} />)}
      {data.later.length > 0 && <Group title={`Reportées (${data.later.length})`}>{data.later.map((o: any) => <Parcel key={o._id} o={o} reload={reload} />)}</Group>}
      {data.refused.length > 0 && (
        <Group title={`Refusées, à rapporter au dépôt (${data.refused.length})`}>
          {data.refused.map((o: any) => <p key={o._id} className="card text-sm">{o.number} · {o.customer.name}</p>)}
        </Group>
      )}
      {data.delivered.length > 0 && (
        <Group title={`Livrées aujourd’hui (${data.delivered.length})`}>
          {data.delivered.map((o: any) => <p key={o._id} className="card flex justify-between text-sm"><span>{o.number} · {o.customer.name}</span><b>{dh(o.collected ?? 0)}</b></p>)}
        </Group>
      )}
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <details className="space-y-2"><summary className="cursor-pointer font-semibold">{title}</summary><div className="space-y-2 pt-2">{children}</div></details>
);

function Parcel({ o, reload }: { o: any; reload: () => Promise<unknown> }) {
  const [ask, setAsk] = useState<'delivered' | 'postponed' | null>(null);
  const [value, setValue] = useState('');
  const { busy, error, run } = useAction();
  const due = o.paymentMethod === 'cod' ? o.total : 0;
  const { name, phone, address, city } = o.customer;
  const send = (body: object) => run(async () => {
    try { await api(`/courier/${o._id}`, body); } finally { await reload(); }
    setAsk(null);
  });

  return (
    <article className="card space-y-3" aria-label={o.number}>
      <div className="flex justify-between gap-2">
        <div><b className="text-lg">{name}</b><p className="text-sm text-stone-600">{[address, city].filter(Boolean).join(', ') || 'Adresse non renseignée'}</p></div>
        <div className="text-right"><b className="whitespace-nowrap text-lg">{dh(due)}</b><p className="text-xs text-stone-500">{due ? 'à encaisser' : 'déjà payée'}</p></div>
      </div>
      <p className="text-sm text-stone-500">{o.number} · {o.items.map((i: any) => `${i.qty} × ${i.label}`).join(', ')}</p>
      {o.notes.map((n: string, i: number) => <p key={i} className="rounded-xl bg-amber-50 p-2 text-sm">{n}</p>)}
      {o.delivery?.result === 'no_answer' && <p className="text-sm font-semibold text-orange-600">Pas de réponse ({o.delivery.attempts} fois)</p>}
      {o.delivery?.result === 'postponed' && <p className="text-sm font-semibold text-orange-600">Reportée au {new Date(o.delivery.date).toLocaleDateString('fr-MA')}</p>}
      <div className="grid grid-cols-2 gap-2">
        <a className="btn-light" href={`tel:${phone}`}>📞 Appeler</a>
        <a className="btn-light" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([address, city, 'Maroc'].filter(Boolean).join(', '))}`}>📍 Itinéraire</a>
      </div>
      <Error text={error} />
      <button className="btn w-full !py-3" disabled={busy} onClick={() => { setAsk('delivered'); setValue(String(due)); }}>✓ Livré</button>
      <div className="grid grid-cols-3 gap-2 text-sm">
        <button className="btn-light !px-1" disabled={busy} onClick={() => send({ result: 'no_answer' })}>Pas de réponse</button>
        <button className="btn-light !px-1" disabled={busy} onClick={() => { setAsk('postponed'); setValue(tomorrow()); }}>Reporté</button>
        <button className="btn-light !px-1" disabled={busy} onClick={() => window.confirm(`${name} a refusé la commande ?`) && send({ result: 'refused' })}>Refusé</button>
      </div>
      {ask && (
        <form className="space-y-2 border-t pt-3" onSubmit={(e) => {
          e.preventDefault();
          send(ask === 'delivered' ? { result: ask, amount: Number(value) } : { result: ask, date: value });
        }}>
          {ask === 'delivered'
            ? <Field label="Montant reçu (DH)"><input className="input" type="number" inputMode="decimal" min="0" step="0.01" required value={value} onChange={(e) => setValue(e.target.value)} /></Field>
            : <Field label="Nouveau jour"><input className="input" type="date" min={tomorrow()} required value={value} onChange={(e) => setValue(e.target.value)} /></Field>}
          <div className="flex gap-2">
            <button type="button" className="btn-light flex-1" onClick={() => setAsk(null)}>Annuler</button>
            <button className="btn flex-1" disabled={busy}>{ask === 'delivered' ? 'Confirmer la livraison' : 'Valider le report'}</button>
          </div>
        </form>
      )}
    </article>
  );
}
