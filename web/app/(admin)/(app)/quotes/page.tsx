'use client';
import { Error, useAction, useData } from '@/components/ui';
import { api, download } from '@/lib/api';
import { when } from '@/lib/labels';

const STATUS: Record<string, string> = { NOUVEAU: 'Nouveau', TRAITE: 'Traité', PERDU: 'Perdu' };

export default function Quotes() {
  const { data, error, reload } = useData<any[]>('/quotes');
  const action = useAction();
  return (
    <>
      <h1 className="text-xl font-bold">Demandes de devis</h1>
      <Error text={error || action.error} />
      {data?.length === 0 && <p className="py-10 text-center text-stone-500">Aucune demande.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {data?.map((q) => (
          <div key={q._id} className="card space-y-2 text-sm">
            <p className="flex justify-between"><b className="text-base">{q.name}{q.company && ` · ${q.company}`}</b><span className="text-stone-400">{q.number} · {when(q.createdAt)}</span></p>
            <p><a className="font-semibold text-brand" href={`tel:${q.phone}`}>{q.phone}</a>{q.city && ` · ${q.city}`}</p>
            <p>{[`${q.quantity} × ${q.productType}`, q.size, q.material, q.color, `${q.printColors} couleur(s)`].filter(Boolean).join(' · ')}</p>
            {q.details && <p className="text-stone-600">{q.details}</p>}
            <div className="flex gap-2">
              <select className="input !w-40" value={q.status} onChange={(e) => action.run(async () => { await api(`/quotes/${q._id}`, { status: e.target.value }, 'PATCH'); await reload(); })}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {q.logo?.name && <button className="btn-light" onClick={() => action.run(() => download(`/quotes/${q._id}/logo`, q.logo.name))}>Télécharger le logo</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
