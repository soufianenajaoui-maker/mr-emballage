import type { Metadata } from 'next';
import Link from 'next/link';
import { CartLink } from '@/components/CartLink';
import { shopFetch, waLink, type ShopSettings } from '@/lib/shop';

export const metadata: Metadata = {
  title: 'MR Emballage — Emballages au Maroc',
  description: 'Sachets e-commerce, sacs, boîtes et cartons, vierges ou personnalisés avec votre logo. Paiement à la livraison.',
};
export const dynamic = 'force-dynamic';

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const settings = await shopFetch<ShopSettings>('/settings');
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 p-3">
          <Link href="/" className="flex-1 text-lg font-bold text-brand">MR Emballage</Link>
          <Link href="/devis" className="text-sm font-semibold">Devis personnalisé</Link>
          <CartLink />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 p-4">{children}</main>
      <footer className="border-t bg-white p-6 text-center text-sm text-stone-500">
        <p>© MR Emballage · Paiement à la livraison partout au Maroc</p>
        {settings?.whatsapp && <p className="mt-1"><a className="font-semibold text-brand" href={waLink(settings.whatsapp)}>WhatsApp : {settings.whatsapp}</a></p>}
      </footer>
    </div>
  );
}
