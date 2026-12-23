'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Error, Field, useAction } from '@/components/ui';
import { api } from '@/lib/api';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/auth/forgot', { email }); setSent(true); }); }}>
        <h1 className="text-xl font-bold">Mot de passe oublié</h1>
        {sent ? <p>Si un compte utilise cette adresse, un lien valable 30 minutes vient d’être envoyé.</p> : (
          <>
            <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Error text={error} />
            <button className="btn w-full" disabled={busy}>Recevoir le lien</button>
          </>
        )}
        <p className="text-center"><Link href="/admin/login" className="text-sm font-semibold text-brand">Retour à la connexion</Link></p>
      </form>
    </main>
  );
}
