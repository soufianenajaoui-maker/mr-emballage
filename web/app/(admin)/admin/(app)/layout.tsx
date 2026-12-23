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
  const [open, setOpen] = useState(false);

  useEffect(() => { if (ready && !user) router.replace('/admin/login'); }, [ready, user, router]);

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

  useEffect(() => { setOpen(false); }, [path]);

  if (!user) return <p className="p-8 text-center text-stone-500">Chargement…</p>;

  const admin = user.role === 'admin';
  const sections: [string, [string, string][]][] = [
    ['Ventes', ['admin', 'agent'].includes(user.role) ? [...(admin ? [['/admin/dashboard', 'Dashboard'] as [string, string]] : []), ['/admin/confirmation', 'Confirmation'], ['/admin/orders', 'Commandes'], ...(admin ? [['/admin/quotes', 'Devis'] as [string, string]] : [])] : []],
    ['Catalogue', admin ? [['/admin/products', 'Produits'], ['/admin/stock', 'Stock'], ['/admin/categories', 'Catégories']] : []],
    ['Livraison', admin ? [['/admin/deliveries', 'Livreurs']] : user.role === 'livreur' ? [['/admin/tournee', 'Ma tournée']] : []],
    ['Équipe', admin ? [['/admin/team', 'Membres']] : []],
    ['Compte', [['/admin/settings', admin ? 'Paramètres' : 'Mon compte']]],
  ];

  return (
    <div className="lg:pl-60 print:pl-0">
      {toast && <div role="status" className="fixed inset-x-4 top-4 z-40 mx-auto max-w-md rounded-xl bg-stone-900 p-3 text-center text-white shadow-lg">{toast}</div>}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-white p-3 lg:hidden">
        <button className="btn-light !px-3 !py-1.5" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(true)}>☰</button>
        <img src="/logo.png" alt="" className="h-9 w-9" /><b className="text-brand">MR Emballage</b>
      </header>
      {open && <button className="fixed inset-0 z-20 bg-black/40 lg:hidden" aria-label="Fermer le menu" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-30 w-60 overflow-y-auto border-r bg-white p-3 transition-transform lg:translate-x-0 print:hidden ${open ? 'translate-x-0' : 'invisible -translate-x-full lg:visible'}`}>
        <p className="flex items-center gap-2 p-2 text-lg font-bold text-brand"><img src="/logo.png" alt="" className="h-10 w-10" />MR Emballage</p>
        <nav className="space-y-4 pt-2">
          {sections.filter(([, links]) => links.length).map(([title, links]) => (
            <div key={title}>
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">{title}</p>
              {links.map(([href, label]) => (
                <Link key={href} href={href} className={`block rounded-xl px-3 py-2.5 text-sm font-semibold ${path.startsWith(href) ? 'bg-brand-soft text-brand' : 'text-stone-600 hover:bg-stone-100'}`}>{label}</Link>
              ))}
            </div>
          ))}
          <a href="/" target="_blank" className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-stone-600 hover:bg-stone-100">Voir le site ↗</a>
        </nav>
      </aside>
      <main className="mx-auto max-w-2xl space-y-3 p-3 lg:max-w-6xl lg:space-y-4 lg:p-8">{children}</main>
    </div>
  );
}
