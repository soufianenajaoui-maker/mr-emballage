'use client';
import Link from 'next/link';
import { use, useState } from 'react';
import { Error, Field, useAction } from '@/components/ui';
import { api } from '@/lib/api';

export default function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = use(searchParams);
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/auth/reset', { token, password }); setDone(true); }); }}>
        <h1 className="text-xl font-bold">Nouveau mot de passe</h1>
        {done ? <p>Mot de passe modifié.</p> : (
          <>
            <Field label="8 caractères minimum"><input className="input" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <Error text={error} />
            <button className="btn w-full" disabled={busy}>Enregistrer</button>
          </>
        )}
        <p className="text-center"><Link href="/admin/login" className="text-sm font-semibold text-brand">Se connecter</Link></p>
      </form>
    </main>
  );
}
