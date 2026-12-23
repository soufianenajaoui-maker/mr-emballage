'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { LinesEditor, type Line } from '@/components/Lines';
import { Badge, Error, Field, useAction, useData } from '@/components/ui';
import { api, download } from '@/lib/api';
import { SOURCE, STATUS, dh, when } from '@/lib/labels';

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const admin = user!.role === 'admin';
  const { data: o, error: loadError, reload } = useData<any>(`/orders/${id}`);
  const { data: users } = useData<any[]>(admin ? '/users' : null);
  const { data: variants = [] } = useData<any[]>('/products/variants');
  const { busy, error, run } = useAction();
  const [ask, setAsk] = useState<'REPORTE' | 'ANNULE' | null>(null);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [edit, setEdit] = useState<{ customer: any; lines: Line[] } | null>(null);

  if (!o) return <Error text={loadError} />;
  const phone = o.customer.phone;

  const change = async (status: string, extra: object = {}) => {
    await run(async () => {
      const next = await api(`/orders/${id}/status`, { status, ...extra });
      setAsk(null); setValue('');
      // Once an agent closes an order it leaves their list.
      if (!admin && !['EN_CONFIRMATION', 'PAS_DE_REPONSE', 'REPORTE'].includes(next.status)) router.replace('/admin/orders');
      else await reload();
    });
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <Link href="/admin/orders" className="btn-light !px-3">←</Link>
        <h1 className="flex-1 text-lg font-bold">{o.number}</h1>
        <Badge status={o.status} attempts={o.attempts} />
      </div>
      {o.duplicateOf && (
        <Link href={`/admin/orders/${o.duplicateOf._id}`} className="block rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">
          Doublon possible de {o.duplicateOf.number} (même numéro sous 48 h)
        </Link>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-4">
      <div className="space-y-3">
      {edit ? (
        <form className="card space-y-3" onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await api(`/orders/${id}`, { customer: edit.customer, ...(o.stockState === 'none' ? { items: edit.lines } : {}) }, 'PATCH');
            setEdit(null); await reload();
          });
        }}>
          {([['name', 'Client'], ['phone', 'Téléphone'], ['city', 'Ville'], ['address', 'Adresse']] as const).map(([k, label]) => (
            <Field key={k} label={label}><input className="input" value={edit.customer[k]} onChange={(e) => setEdit({ ...edit, customer: { ...edit.customer, [k]: e.target.value } })} /></Field>
          ))}
          {o.stockState === 'none' && <LinesEditor variants={variants} lines={edit.lines} onChange={(lines) => setEdit({ ...edit, lines })} />}
          <div className="flex gap-2">
            <button type="button" className="btn-light flex-1" onClick={() => setEdit(null)}>Annuler</button>
            <button className="btn flex-1" disabled={busy}>Enregistrer</button>
          </div>
        </form>
      ) : (
        <div className="card space-y-2">
          <div className="flex justify-between">
            <b className="text-lg">{o.customer.name}</b>
            <button className="text-sm font-semibold text-brand" onClick={() => setEdit({
              customer: { name: o.customer.name, phone, city: o.customer.city, address: o.customer.address },
              lines: o.items.map((i: any) => ({ variantId: i.variant, qty: i.qty })),
            })}>Modifier</button>
          </div>
          <p className="text-sm text-stone-600">{[o.customer.city, o.customer.address].filter(Boolean).join(' · ') || 'Adresse non renseignée'}</p>
          <div className="flex gap-2">
            <a className="btn flex-1" href={`tel:${phone}`}>Appeler {phone}</a>
            <a className="btn-light" href={`https://wa.me/212${phone.slice(1)}`} target="_blank" rel="noreferrer">WhatsApp</a>
          </div>
        </div>
      )}

      <div className="card space-y-2">
        {o.items.map((i: any) => (
          <div key={i.sku} className="flex justify-between gap-3 text-sm">
            <span>{i.label}<br /><span className="text-stone-500">{i.sku} · {i.qty} × {dh(i.unitPrice)}</span></span>
            <b className="whitespace-nowrap">{dh(i.qty * i.unitPrice)}</b>
          </div>
        ))}
        <div className="space-y-1 border-t pt-2 text-sm">
          {o.shippingFee > 0 && <p className="flex justify-between"><span>Livraison</span><span>{dh(o.shippingFee)}</span></p>}
          {o.discount > 0 && <p className="flex justify-between"><span>Remise</span><span>−{dh(o.discount)}</span></p>}
          <p className="flex justify-between text-lg font-bold"><span>Total</span><span>{dh(o.total)}</span></p>
          <p className="text-stone-500">{o.paymentMethod === 'cod' ? 'Paiement à la livraison' : 'Virement'} · {SOURCE[o.source]}</p>
        </div>
      </div>

      </div>
      <div className="space-y-3">
      <Error text={error} />
      {o.actions.length > 0 && (
        <div className="card space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {o.actions.map((s: string) => (
              <button key={s} disabled={busy} className={s === 'CONFIRME' ? 'btn col-span-2' : 'btn-light'}
                onClick={() => (s === 'REPORTE' || s === 'ANNULE' ? (setAsk(s), setValue('')) : change(s))}>
                {STATUS[s].action}
              </button>
            ))}
          </div>
          {ask && (
            <form className="space-y-2 border-t pt-3" onSubmit={(e) => {
              e.preventDefault();
              change(ask, ask === 'REPORTE' ? { callbackAt: new Date(value).toISOString() } : { reason: value });
            }}>
              <Field label={ask === 'REPORTE' ? 'Rappeler le' : "Motif d'annulation"}>
                <input className="input" required type={ask === 'REPORTE' ? 'datetime-local' : 'text'} value={value} onChange={(e) => setValue(e.target.value)} />
              </Field>
              <button className="btn w-full" disabled={busy}>Valider</button>
            </form>
          )}
        </div>
      )}

      {admin && (
        <div className="card space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Fichiers</h2>
            <Link href={`/admin/print/${o._id}`} className="text-sm font-semibold text-brand">Bon de livraison</Link>
          </div>
          {o.files.map((f: any) => (
            <button key={f.id} className="block text-sm text-brand underline" onClick={() => run(() => download(`/orders/${id}/files/${f.id}`, f.name))}>
              {f.kind === 'bat' ? 'BAT' : 'Logo'} — {f.name}
            </button>
          ))}
          {(['logo', 'bat'] as const).map((kind) => (
            <label key={kind} className="block text-sm text-stone-600">Ajouter {kind === 'bat' ? 'un BAT' : 'un logo'}
              <input type="file" accept=".png,.jpg,.jpeg,.pdf,.ai" className="mt-1 block w-full" disabled={busy} onChange={(e) => {
                const input = e.target;
                const file = input.files?.[0];
                if (!file) return;
                const form = new FormData();
                form.append('kind', kind);
                form.append('file', file);
                run(async () => { await api(`/orders/${id}/files`, form); input.value = ''; await reload(); });
              }} />
            </label>
          ))}
        </div>
      )}
      {admin && (
        <div className="card">
          <Field label="Agent">
            <select className="input" value={o.assignedTo?._id ?? ''} onChange={(e) => e.target.value && run(async () => {
              await api('/orders/assign', { orderIds: [id], agentId: e.target.value }); await reload();
            })}>
              <option value="">Non affectée</option>
              {users?.filter((u) => u.role === 'agent' && u.active).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
          </Field>
          {['CONFIRME', 'PREPARE', 'EXPEDIE'].includes(o.status) && (
            <Field label="Livreur (remettre le colis)">
              <select className="input" disabled={busy} value={o.courier?._id ?? ''} onChange={(e) => e.target.value && run(async () => {
                await api('/deliveries/dispatch', { orderIds: [id], courierId: e.target.value }); await reload();
              })}>
                <option value="">Aucun</option>
                {users?.filter((u) => u.role === 'livreur' && (u.active || u._id === o.courier?._id)).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
              </select>
            </Field>
          )}
          {o.courier && !['CONFIRME', 'PREPARE', 'EXPEDIE'].includes(o.status) && <p className="mt-2 text-sm text-stone-600">Livreur : {o.courier.name}</p>}
        </div>
      )}

      <div className="card space-y-2">
        <h2 className="font-semibold">Notes</h2>
        {o.notes.map((n: any, i: number) => <p key={i} className="text-sm">{n.text} <span className="text-stone-400">— {n.by?.name ?? 'Client (site)'}, {when(n.at)}</span></p>)}
        <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          run(async () => { await api(`/orders/${id}/notes`, { text: note }); setNote(''); await reload(); });
        }}>
          <input className="input" placeholder="Ajouter une note…" value={note} onChange={(e) => setNote(e.target.value)} required />
          <button className="btn-light" disabled={busy}>OK</button>
        </form>
      </div>

      <div className="card space-y-1">
        <h2 className="font-semibold">Historique</h2>
        {o.history.map((x: any, i: number) => (
          <p key={i} className="text-sm text-stone-600">{when(x.at)} · <b>{STATUS[x.status].label}</b> · {x.by?.name ?? 'Client (site)'}{x.note ? ` — ${x.note}` : ''}</p>
        ))}
      </div>
      </div>
      </div>
    </>
  );
}
