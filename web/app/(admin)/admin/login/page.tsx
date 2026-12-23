'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { Error, Field, useAction } from '@/components/ui';
import { api, setSession } from '@/lib/api';

export default function Login() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  useEffect(() => { if (user) router.replace({ admin: '/admin/dashboard', agent: '/admin/confirmation', livreur: '/admin/tournee', production: '/admin/settings' }[user.role]); }, [user, router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <form className="card space-y-4" onSubmit={(e) => {
        e.preventDefault();
        run(async () => setUser(setSession(await api('/auth/login', { identifier, password }))));
      }}>
        <img src="/logo.png" alt="" className="mx-auto h-24 w-24" />
        <h1 className="text-center text-2xl font-bold text-brand">MR Emballage</h1>
        <Field label="Email ou téléphone"><input className="input" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} /></Field>
        <Field label="Mot de passe"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Error text={error} />
        <button className="btn w-full" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <p className="text-center"><Link href="/admin/forgot" className="text-sm font-semibold text-brand">Mot de passe oublié ?</Link></p>
      </form>
    </main>
  );
}
