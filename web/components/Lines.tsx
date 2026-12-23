'use client';
import { dh } from '@/lib/labels';

export interface Line { variantId: string; qty: number }

export const priceFor = (tiers: { qty: number; unitPrice: number }[], qty: number) =>
  [...tiers].sort((a, b) => a.qty - b.qty).reduce((p, t) => (qty >= t.qty ? t.unitPrice : p), tiers[0]?.unitPrice ?? 0);

export const variantLabel = (v: any) => [v.product.name, v.size, v.material, v.color].filter(Boolean).join(' · ');

export function LinesEditor({ variants, lines, onChange }: { variants: any[]; lines: Line[]; onChange: (l: Line[]) => void }) {
  const set = (i: number, patch: Partial<Line>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-3">
      {lines.map((line, i) => {
        const v = variants.find((x) => x._id === line.variantId);
        return (
          <div key={i} className="space-y-2 rounded-xl border border-stone-200 p-3">
            <select required className="input" value={line.variantId} onChange={(e) => set(i, { variantId: e.target.value })}>
              <option value="">Choisir un article…</option>
              {variants.filter((x) => (x.active && x.product.active) || x._id === line.variantId).map((x) => (
                <option key={x._id} value={x._id}>{variantLabel(x)} ({x.sku}) — dispo {x.available}</option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <input className="input !w-28" type="number" inputMode="numeric" min={1} required aria-label="Quantité"
                value={line.qty || ''} onChange={(e) => set(i, { qty: Number(e.target.value) })} />
              <span className="flex-1 text-sm text-stone-600">
                {v && line.qty > 0 && `× ${dh(priceFor(v.tiers, line.qty))} = ${dh(priceFor(v.tiers, line.qty) * line.qty)}`}
              </span>
              {lines.length > 1 && (
                <button type="button" className="text-sm text-rose-700" onClick={() => onChange(lines.filter((_, j) => j !== i))}>Retirer</button>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" className="btn-light w-full" onClick={() => onChange([...lines, { variantId: '', qty: 100 }])}>+ Ajouter un article</button>
    </div>
  );
}
