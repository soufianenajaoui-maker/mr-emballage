'use client';
import { useState } from 'react';
import { Error, useAction, useData } from '@/components/ui';
import { download } from '@/lib/api';
import { SOURCE, dh } from '@/lib/labels';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date());
const daysAgo = (n: number) => { const d = new Date(`${today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const PRESETS = [['Aujourd’hui', 0], ['7 jours', 6], ['30 jours', 29]] as const;
const shortDay = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const rate = (v: number | null) => (v === null ? '—' : `${v} %`);

const Tile = ({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) => (
  <div className="card">
    <p className="text-sm text-stone-500">{label}</p>
    <p className="text-2xl font-bold">{value}</p>
    {hint && <p className="text-xs text-stone-400">{hint}</p>}
  </div>
);

export default function Dashboard() {
  const [range, setRange] = useState({ from: daysAgo(6), to: today() });
  const query = `from=${range.from}&to=${range.to}`;
  const { data: s, error } = useData<any>(`/dashboard?${query}`);
  const { data: users } = useData<any[]>('/users');
  const { data: stats } = useData<any>('/users/stats');
  const { data: stock } = useData<any>('/stock/summary');
  const action = useAction();
  const agents = users?.filter((u) => u.role === 'agent') ?? [];

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">Dashboard</h1>
        <button className="btn-light" disabled={action.busy} onClick={() => action.run(() => download(`/dashboard/export?${query}`, `commandes-${range.from}-${range.to}.xlsx`))}>Export Excel</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map(([label, n]) => {
          const on = range.from === daysAgo(n) && range.to === today();
          return <button key={label} className={`rounded-full px-4 py-2 text-sm font-medium ${on ? 'bg-brand text-white' : 'bg-white'}`} onClick={() => setRange({ from: daysAgo(n), to: today() })}>{label}</button>;
        })}
        <input type="date" aria-label="Du" className="input !w-40" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
        <input type="date" aria-label="Au" className="input !w-40" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
      </div>
      <Error text={error || action.error} />
      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Tile label="Commandes reçues" value={s.orders} hint="hors doublons" />
            <Tile label="Taux de confirmation" value={rate(s.confirmationRate)} hint={`${s.confirmed} confirmées`} />
            <Tile label="Taux de livraison" value={rate(s.deliveryRate)} hint={`sur ${s.shipped} expédiées`} />
            <Tile label="Taux de retour" value={rate(s.returnRate)} hint={`sur ${s.shipped} expédiées`} />
            <Tile label="Chiffre d’affaires livré" value={dh(s.revenue)} hint={`${s.delivered} commandes livrées`} />
            <Tile label="Bénéfice brut estimé" value={dh(s.profit)} hint={s.missingCost ? `⚠ coût manquant sur ${s.missingCost} commande(s)` : 'sans livraison ni dépenses'} />
          </div>

          <div className="card">
            <h2 className="mb-2 font-semibold">En ce moment</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {([['À confirmer', 'toConfirm'], ['Confirmées', 'confirmed'], ['Préparées', 'prepared'], ['En route Casa', 'shippedCasa'], ['En route hors Casa', 'shippedOutside'], ['Livrées', 'delivered'], ['Retournées', 'returned']] as const).map(([label, k]) => (
                <div key={k} className="rounded-xl bg-stone-50 p-2"><p className="text-xl font-bold">{s.pipeline[k]}</p><p className="text-xs text-stone-500">{label}</p></div>
              ))}
            </div>
            {stock && stock.low > 0 && <p className="mt-3 text-sm font-semibold text-rose-600">⚠ {stock.low} article(s) en stock bas</p>}
          </div>

          {s.days.length > 1 && <DailyChart days={s.days} />}

          <div className="grid items-start gap-3 lg:grid-cols-3">
            <Ranking title="Meilleurs produits (livrés)" rows={s.topProducts} format={dh} />
            <Ranking title="Villes (commandes)" rows={s.topCities} />
            <Ranking title="Sources (commandes)" rows={s.sources.map((r: any) => ({ ...r, name: SOURCE[r.name] ?? r.name }))} />
          </div>

          {agents.length > 0 && stats && (
            <div className="card">
              <h2 className="mb-2 font-semibold">Agents <span className="text-sm font-normal text-stone-500">(depuis le début)</span></h2>
              {agents.map((a) => (
                <p key={a._id} className="flex justify-between border-b py-1.5 text-sm last:border-0">
                  <span>{a.name}</span><span><b>{stats[a._id]?.confirmed ?? 0}</b> / {stats[a._id]?.assigned ?? 0} confirmées · {stats[a._id]?.rate ?? 0} %</span>
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

/** One series, so no legend: the title names it. Hover or tap a column to read it; the table repeats the values. */
function DailyChart({ days }: { days: { day: string; orders: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.orders));
  const shown = active === null ? null : days[active];
  return (
    <div className="card">
      <div className="flex justify-between">
        <h2 className="font-semibold">Commandes par jour</h2>
        <p className="text-sm text-stone-600" aria-live="polite">{shown ? `${shortDay(shown.day)} : ${shown.orders}` : `max ${max}`}</p>
      </div>
      <div className="mt-3 flex h-40 items-stretch gap-0.5 border-b border-stone-300" onMouseLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button key={d.day} type="button" aria-label={`${shortDay(d.day)} : ${d.orders} commandes`} className="flex min-w-0 flex-1 items-end justify-center"
            onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)}>
            <span className={`w-full max-w-6 rounded-t ${active === i ? 'bg-brand-bright' : 'bg-brand'}`} style={{ height: `${(d.orders / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="flex justify-between pt-1 text-xs text-stone-500"><span>{shortDay(days[0].day)}</span><span>{shortDay(days[days.length - 1].day)}</span></div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-brand">Voir le tableau</summary>
        <table className="mt-1 w-48"><tbody>{days.map((d) => <tr key={d.day}><td>{shortDay(d.day)}</td><td className="text-right">{d.orders}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}

function Ranking({ title, rows, format = String }: { title: string; rows: { name: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="card space-y-2">
      <h2 className="font-semibold">{title}</h2>
      {!rows.length && <p className="text-sm text-stone-400">Aucune donnée sur la période.</p>}
      {rows.map((r) => (
        <div key={r.name} className="text-sm">
          <p className="flex justify-between gap-2"><span className="truncate" title={r.name}>{r.name}</span><b className="whitespace-nowrap">{format(r.value)}</b></p>
          <div className="h-2"><div className="h-full rounded-r bg-brand" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
