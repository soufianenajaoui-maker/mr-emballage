'use client';
import { useEffect, useState } from 'react';
import { Error, Field, useAction, useData } from '@/components/ui';
import { api } from '@/lib/api';

export function ShopSettingsForm() {
  const { data } = useData<any>('/settings');
  const [f, setF] = useState({ feeCasa: '', feeOther: '', whatsapp: '' });
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (data) setF({ feeCasa: String(data.feeCasa ?? ''), feeOther: String(data.feeOther ?? ''), whatsapp: data.whatsapp });
  }, [data]);
  const fee = (v: string) => (v === '' ? null : Number(v));
  return (
    <form className="card space-y-3 lg:max-w-xl" onSubmit={(e) => {
      e.preventDefault();
      run(() => api('/settings', { feeCasa: fee(f.feeCasa), feeOther: fee(f.feeOther), whatsapp: f.whatsapp }, 'PUT'));
    }}>
      <h2 className="font-semibold">Réglages du site</h2>
      <Field label="Livraison Casablanca (DH) — vide : confirmée par téléphone"><input className="input" type="number" min={0} step="any" value={f.feeCasa} onChange={(e) => setF({ ...f, feeCasa: e.target.value })} /></Field>
      <Field label="Livraison autres villes (DH)"><input className="input" type="number" min={0} step="any" value={f.feeOther} onChange={(e) => setF({ ...f, feeOther: e.target.value })} /></Field>
      <Field label="Numéro WhatsApp affiché sur le site"><input className="input" type="tel" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></Field>
      <Error text={error} />
      <button className="btn w-full" disabled={busy}>Enregistrer</button>
    </form>
  );
}
