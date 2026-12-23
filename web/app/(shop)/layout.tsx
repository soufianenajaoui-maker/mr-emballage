import type { Metadata } from 'next';
import Link from 'next/link';
import { CartLink } from '@/components/CartLink';
import { MailIcon, PhoneIcon, SearchIcon, WhatsAppIcon } from '@/components/icons';
import { CONTACT, shopFetch, waLink, type ShopSettings } from '@/lib/shop';

export const metadata: Metadata = {
  title: 'MR Emballage — Emballages au Maroc',
  description: 'Sachets e-commerce, sacs, boîtes et cartons, vierges ou personnalisés avec votre logo. Paiement à la livraison.',
};
export const dynamic = 'force-dynamic';

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const settings = await shopFetch<ShopSettings>('/settings');
  const categories = (await shopFetch<string[]>('/categories')) ?? [];
  const whatsapp = settings?.whatsapp || CONTACT.phone;
  const tel = `tel:${CONTACT.phone.replace(/\s/g, '')}`;
  const nav = 'whitespace-nowrap py-3 hover:text-brand';
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="bg-brand-bright text-sm font-semibold text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2">
          <p className="hidden sm:block">Bienvenue chez Mr Emballage, votre boutique en ligne !</p>
          <a href={tel} className="mx-auto flex items-center gap-2 sm:mx-0"><PhoneIcon className="h-4 w-4" />{CONTACT.phone}</a>
        </div>
      </div>
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 p-3">
          <Link href="/" className="mr-auto lg:mr-0"><img src="/logo.png" alt="MR Emballage" className="h-16 w-16 lg:h-20 lg:w-20" /></Link>
          <form action="/" role="search" className="order-last flex w-full items-center rounded-xl border bg-stone-50 focus-within:border-brand lg:order-none lg:w-auto lg:flex-1">
            <input className="min-w-0 flex-1 bg-transparent px-4 py-3 outline-none" type="search" name="q" placeholder="Recherche de produits…" aria-label="Rechercher un produit" />
            <button className="px-4 text-stone-600" aria-label="Rechercher"><SearchIcon /></button>
          </form>
          <CartLink />
        </div>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 border-t px-3">
          <nav className="flex flex-wrap items-center gap-x-6 text-sm font-semibold text-stone-700">
            <Link href="/" className={nav}>Accueil</Link>
            <details className="relative">
              <summary className={`${nav} cursor-pointer`}>Catégories</summary>
              <div className="absolute left-0 z-20 w-56 rounded-xl border bg-white p-2 shadow-lg">
                {categories.map((c) => <a key={c} href={`/?categorie=${encodeURIComponent(c)}#produits`} className="block rounded-lg px-3 py-2 hover:bg-brand-soft">{c}</a>)}
              </div>
            </details>
            <Link href="/#produits" className={nav}>Catalogue</Link>
            <Link href="/devis" className={nav}>Devis personnalisé</Link>
            <a href="#contact" className={nav}>Contact</a>
          </nav>
          <div className="hidden items-center gap-6 py-2 text-sm lg:flex">
            <a href={tel} className="flex items-center gap-2"><PhoneIcon className="h-6 w-6 text-brand-bright" /><span>Contactez-nous<br /><b className="text-brand">{CONTACT.phone}</b></span></a>
            <a href={`mailto:${CONTACT.email}`} className="flex items-center gap-2"><MailIcon className="h-6 w-6 text-brand-bright" /><span>Email<br /><b className="text-brand">{CONTACT.email}</b></span></a>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 p-4">{children}</main>
      <footer id="contact" className="border-t-4 border-brand-bright bg-white p-6 text-center text-sm text-stone-500">
        <img src="/logo.png" alt="" className="mx-auto mb-2 h-14 w-14" />
        <p><a href={tel} className="font-semibold text-brand">{CONTACT.phone}</a> · <a href={`mailto:${CONTACT.email}`} className="font-semibold text-brand">{CONTACT.email}</a></p>
        <p className="mt-1">© MR Emballage · Paiement à la livraison partout au Maroc</p>
      </footer>
      <a href={waLink(whatsapp)} target="_blank" rel="noreferrer" aria-label="Écrire sur WhatsApp" className="fixed bottom-4 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg"><WhatsAppIcon /></a>
    </div>
  );
}
