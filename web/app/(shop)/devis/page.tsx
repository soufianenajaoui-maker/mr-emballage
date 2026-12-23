'use client';
import { use, useState } from 'react';
import { Error, Field, useAction } from '@/components/ui';
import { api } from '@/lib/api';
import { CATEGORIES } from '@/lib/labels';

export default function Quote({ searchParams }: { searchParams: Promise<{ produit?: string }> }) {
  const { produit = '' } = use(searchParams);
  const [number, setNumber] = useState('');
  const { busy, error, run } = useAction();
  if (number) {
    return (
      <div className="card mx-auto max-w-md space-y-2 text-center">
        <h1 className="text-xl font-bold text-brand">Demande envoyée</h1>
        <p>Référence <b>{number}</b>. Nous vous contactons avec le prix et la maquette.</p>
      </div>
    );
  }
  const input = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}><input className="input" name={name} {...props} /></Field>
  );
  return (
    <form className="card mx-auto max-w-2xl space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const file = form.get('logo') as File;
      if (!file.size) form.delete('logo');
      run(async () => setNumber((await api('/shop/quotes', form)).number));
    }}>
      <h1 className="text-xl font-bold">Emballage personnalisé avec votre logo</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type d'emballage">
          <input className="input" name="productType" required list="types" defaultValue={produit} />
          <datalist id="types">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        {input('quantity', 'Quantité', { type: 'number', min: 1, required: true })}
        {input('size', 'Dimensions', { placeholder: 'ex. 30×40×10 cm' })}
        {input('material', 'Matière', { placeholder: 'kraft, carton, plastique…' })}
        {input('color', "Couleur de l'emballage")}
        <Field label="Couleurs d'impression">
          <select className="input" name="printColors">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </Field>
      </div>
      <Field label="Votre logo (PNG, JPG, PDF ou AI, 10 Mo max)"><input type="file" name="logo" accept=".png,.jpg,.jpeg,.pdf,.ai" /></Field>
      <Field label="Détails"><textarea className="input" name="details" rows={3} maxLength={1000} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {input('name', 'Nom complet', { required: true, minLength: 2 })}
        {input('phone', 'Téléphone', { type: 'tel', required: true })}
        {input('company', 'Société (facultatif)')}
        {input('city', 'Ville')}
      </div>
      <input name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />
      <Error text={error} />
      <button className="btn w-full" disabled={busy}>{busy ? 'Envoi…' : 'Recevoir mon devis'}</button>
    </form>
  );
}
