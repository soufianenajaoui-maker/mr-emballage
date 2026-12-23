'use client';
import { useState } from 'react';
import { Error, useAction } from '@/components/ui';
import { api, download } from '@/lib/api';

export default function Import() {
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<{ created: number; errors: { row: number; error: string }[] }>();
  const { busy, error, run } = useAction();
  return (
    <>
      <h1 className="text-xl font-bold">Importer depuis Excel</h1>
      <div className="card space-y-3">
        <p className="text-sm text-stone-600">Une commande par ligne. Colonnes obligatoires : nom, telephone, sku, quantite.</p>
        <button className="btn-light w-full" onClick={() => run(() => download('/orders/import/template', 'modele-commandes.xlsx'))}>Télécharger le modèle</button>
        <input type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0]); setResult(undefined); }} />
        <button className="btn w-full" disabled={!file || busy || Boolean(result)} onClick={() => run(async () => {
          const form = new FormData();
          form.append('file', file!);
          setResult(await api('/orders/import', form));
        })}>{busy ? 'Import en cours…' : 'Importer'}</button>
      </div>
      <Error text={error} />
      {result && (
        <div className="card space-y-1">
          <p className="font-semibold">{result.created} commande(s) créée(s), {result.errors.length} erreur(s).</p>
          {result.errors.map((e) => <p key={e.row} className="text-sm text-rose-700">Ligne {e.row} : {e.error}</p>)}
        </div>
      )}
    </>
  );
}
