import Link from 'next/link';
import { BoxIcon, QuoteIcon } from '@/components/icons';
import { dh } from '@/lib/labels';
import { shopFetch, type ShopProduct } from '@/lib/shop';

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ categorie?: string; q?: string }> }) {
  const products = await shopFetch<ShopProduct[]>('/products');
  const { categorie, q = '' } = await searchParams;
  const order = (await shopFetch<string[]>('/categories')) ?? [];
  const categories = [...new Set(products?.map((p) => p.category))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const list = products?.filter((p) =>
    (!categorie || p.category === categorie) && p.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      {!categorie && !q && <Hero />}
      {categories.length > 0 && (
        <div className="flex gap-4 overflow-x-auto py-2 lg:flex-wrap lg:justify-center lg:gap-6 lg:overflow-visible">
          {categories.map((c) => {
            const mine = products!.filter((p) => p.category === c);
            const image = mine.find((p) => p.images[0])?.images[0];
            return (
              <Link key={c} href={`/?categorie=${encodeURIComponent(c)}#produits`} className="w-28 shrink-0 text-center">
                <span className={`mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-dashed bg-white ${c === categorie ? 'border-brand-bright' : 'border-stone-200'}`}>
                  {image ? <img src={image} alt="" className="h-20 w-20 rounded-full object-cover" /> : <BoxIcon className="h-10 w-10 text-brand-bright" />}
                </span>
                <span className="mt-2 block text-sm font-bold text-brand">{c}</span>
                <span className="text-xs text-stone-500">({mine.length} produit{mine.length > 1 ? 's' : ''})</span>
              </Link>
            );
          })}
        </div>
      )}
      <h2 id="produits" className="pt-4 text-center text-2xl font-bold lg:text-3xl">{categorie ?? (q ? `Résultats pour « ${q} »` : 'Nos Produits')}</h2>
      {(categorie || q) && <p className="text-center"><Link href="/#produits" className="text-sm font-semibold text-brand underline">Voir tous les produits</Link></p>}
      {!products && <p className="py-10 text-center text-stone-500">Catalogue momentanément indisponible, réessayez dans une minute.</p>}
      {list?.length === 0 && <p className="py-10 text-center text-stone-500">Aucun produit pour le moment.</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {list?.map((p) => (
          <Link key={p.id} href={`/produit/${p.slug}`} className="card relative !p-0 overflow-hidden border transition hover:border-brand-bright hover:shadow-md">
            {p.isNew && <span className="absolute left-3 top-3 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">Nouveau</span>}
            {p.images[0]
              ? <img src={p.images[0]} alt={p.name} className="aspect-square w-full object-cover" loading="lazy" />
              : <div className="flex aspect-square items-center justify-center bg-brand-soft p-3 text-center text-sm text-brand">{p.category}</div>}
            <div className="p-3">
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-stone-500">à partir de <b className="text-brand">{dh(Math.min(...p.variants.flatMap((v) => v.tiers.map((t) => t.unitPrice))))}</b> / pièce</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

/** The three banners of the home page. */
function Hero() {
  const tile = 'relative overflow-hidden rounded-2xl bg-brand-navy p-5 text-white';
  const dot = <span aria-hidden className="absolute -right-10 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full bg-brand-sun" />;
  return (
    <section className="grid gap-3 lg:grid-cols-[2fr_3fr]">
      <div className="order-last grid gap-3 sm:grid-cols-2 lg:order-first lg:grid-cols-1">
        <div className={tile}>{dot}
          <p className="relative max-w-[16rem] text-lg font-bold uppercase leading-snug">Tout pour des expéditions réussies</p>
          <p className="relative mt-1 text-sm font-bold uppercase text-brand-sun">Emballez – Calez – Fermez – Expédiez</p>
        </div>
        <div className={tile}>{dot}
          <p className="relative max-w-[16rem] text-lg font-bold uppercase leading-snug">Célébrez les différents emballages</p>
          <p className="relative mt-1 text-sm font-bold uppercase text-brand-sun">avec une nouvelle tournure.</p>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl border-8 border-brand-bright bg-white p-6 text-center lg:p-10">
        <img src="/logo.png" alt="" className="h-28 w-28" />
        <h1 className="mt-3 text-2xl font-bold uppercase text-stone-600 lg:text-3xl">Vos emballages, vierges ou à votre logo</h1>
        <p className="mt-1 text-lg font-bold uppercase text-brand">Prix dégressifs selon la quantité</p>
        <Link href="/devis" className="btn mt-4 gap-2"><QuoteIcon />Demander un devis personnalisé</Link>
      </div>
    </section>
  );
}
