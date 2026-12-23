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
    socket.on('quote:new', (q) => { show(`Nouvelle demande de devis ${q.number}`); changed(); });
    socket.on('stock:low', (v) => show(`Stock bas : ${v.sku}`));
    // An expired access token is rejected once; refresh and retry.
    socket.on('connect_error', () => setTimeout(() => refresh().then((u) => u && socket.connect()).catch(() => {}), 5000));
    return () => { socket.close(); };
  }, [user]);

  if (!user) return <p className="p-8 text-center text-stone-500">Chargement…</p>;

  const nav = [
    ...(['admin', 'agent'].includes(user.role) ? [['/orders', 'Commandes']] : []),
    ...(user.role === 'admin' ? [['/stock', 'Stock'], ['/quotes', 'Devis'], ['/team', 'Équipe']] : []),
    ['/more', 'Plus'],
  ];
  return (
    <div className="pb-24 lg:pb-8 lg:pl-56">
      {toast && <div role="status" className="fixed inset-x-4 top-4 z-20 mx-auto max-w-md rounded-xl bg-stone-900 p-3 text-center text-white shadow-lg">{toast}</div>}
      <main className="mx-auto max-w-2xl space-y-3 p-3 lg:max-w-6xl lg:space-y-4 lg:p-8">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t bg-white pb-[env(safe-area-inset-bottom)] lg:right-auto lg:top-0 lg:w-56 lg:border-r lg:border-t-0">
        <p className="hidden p-5 text-lg font-bold text-brand lg:block">MR Emballage</p>
        <div className="mx-auto flex max-w-2xl lg:flex-col lg:gap-1 lg:px-3">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} className={`flex-1 py-4 text-center text-sm font-semibold lg:flex-none lg:rounded-xl lg:px-3 lg:py-2.5 lg:text-left ${path.startsWith(href) ? 'text-brand lg:bg-brand-soft' : 'text-stone-400 lg:text-stone-600 lg:hover:bg-stone-100'}`}>{label}</Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
