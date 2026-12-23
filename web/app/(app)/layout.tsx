'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '@/components/AuthProvider';
import { getToken, refresh } from '@/lib/api';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [toast, setToast] = useState('');

  useEffect(() => { if (ready && !user) router.replace('/login'); }, [ready, user, router]);

  useEffect(() => {
    if (!user) return;
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000', {
      auth: (cb) => cb({ token: getToken() }),
    });
    const changed = () => window.dispatchEvent(new Event('data-changed'));
    const show = (text: string) => { setToast(text); setTimeout(() => setToast(''), 5000); };
    socket.on('order:new', (o) => { show(`Nouvelle commande ${o.number}`); changed(); });
    socket.on('order:updated', changed);
    socket.on('stock:low', (v) => show(`Stock bas : ${v.sku}`));
    // An expired access token is rejected once; refresh and retry.
    socket.on('connect_error', () => setTimeout(() => refresh().then((u) => u && socket.connect()).catch(() => {}), 5000));
    return () => { socket.close(); };
  }, [user]);

  if (!user) return <p className="p-8 text-center text-stone-500">Chargement…</p>;

  const nav = [
    ...(['admin', 'agent'].includes(user.role) ? [['/orders', 'Commandes']] : []),
    ...(user.role === 'admin' ? [['/stock', 'Stock'], ['/team', 'Équipe']] : []),
    ['/more', 'Plus'],
  ];
  return (
    <div className="mx-auto max-w-2xl pb-24">
      {toast && <div role="status" className="fixed inset-x-4 top-4 z-20 mx-auto max-w-md rounded-xl bg-stone-900 p-3 text-center text-white shadow-lg">{toast}</div>}
      <main className="space-y-3 p-3">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} className={`flex-1 py-4 text-center text-sm font-semibold ${path.startsWith(href) ? 'text-brand' : 'text-stone-400'}`}>{label}</Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
