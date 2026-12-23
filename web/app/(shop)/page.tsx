import Link from 'next/link';
import { dh } from '@/lib/labels';
import { shopFetch, type ShopProduct } from '@/lib/shop';

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ categorie?: string; q?: string }> }) {
  const products = await shopFetch<ShopProduct[]>('/products');
  const { categorie, q = '' } = await searchParams;
  const order = (await shopFetch<string[]>('/categories')) ?? [];
  const categories = [...new Set(products?.map((p) => p.category))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const list = products?.filter((p) =>
    (!categorie || p.category === categorie) && p.name.toLowerCase().includes(q.toLowerCase()));
  const chip = (active: boolean) => `whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${active ? 'bg-brand text-white' : 'bg-white'}`;

  return (
    <>
      <section className="rounded-2xl bg-brand p-6 text-white lg:p-10">
        <h1 className="max-w-xl text-2xl font-bold lg:text-4xl">Vos emballages, vierges ou à votre logo</h1>
        <p className="mt-2 max-w-xl text-white/80">Pour boutiques, restaurants, marques et e-commerce. Prix dégressifs selon la quantité.</p>
        <Link href="/devis" className="btn-light mt-4 !border-0 text-brand">Demander un devis personnalisé</Link>
      </section>
      <form className="flex gap-2 lg:max-w-md">
        {categorie && <input type="hidden" name="categorie" value={categorie} />}
        <input className="input" type="search" name="q" defaultValue={q} placeholder="Rechercher un produit…" />
        <button className="btn">OK</button>
      </form>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Link href="/" className={chip(!categorie)}>Tout</Link>
        {categories.map((c) => <Link key={c} href={`/?categorie=${encodeURIComponent(c)}`} className={chip(c === categorie)}>{c}</Link>)}
      </div>
      {!products && <p className="py-10 text-center text-stone-500">Catalogue momentanément indisponible, réessayez dans une minute.</p>}
      {list?.length === 0 && <p className="py-10 text-center text-stone-500">Aucun produit pour le moment.</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {list?.map((p) => (
          <Link key={p.id} href={`/produit/${p.slug}`} className="card !p-0 overflow-hidden transition hover:shadow-md">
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
