'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { Error, Field, useAction } from '@/components/ui';
import { api, setSession } from '@/lib/api';

export default function Login() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  useEffect(() => { if (user) router.replace('/orders'); }, [user, router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <form className="card space-y-4" onSubmit={(e) => {
        e.preventDefault();
        run(async () => setUser(setSession(await api('/auth/login', { phone, password }))));
      }}>
        <h1 className="text-center text-2xl font-bold text-brand">MR Emballage</h1>
        <Field label="Téléphone"><input className="input" type="tel" autoComplete="username" required value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="Mot de passe"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Error text={error} />
        <button className="btn w-full" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
    </main>
  );
}
