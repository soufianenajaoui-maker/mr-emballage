import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddToCart } from '@/components/AddToCart';
import { shopFetch, type ShopProduct } from '@/lib/shop';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = await shopFetch<ShopProduct>(`/products/${encodeURIComponent((await params).id)}`);
  if (!p) return {};
  return { title: p.seoTitle || `${p.name} — MR Emballage`, description: p.seoDescription || p.description.slice(0, 160) };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const product = await shopFetch<ShopProduct>(`/products/${encodeURIComponent((await params).id)}`);
  if (!product) notFound();
  return (
    <>
      <Link href="/" className="text-sm font-semibold text-brand">← Catalogue</Link>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {product.images.length ? (
          <div className="space-y-2">
            <img src={product.images[0]} alt={product.name} className="w-full rounded-2xl bg-white object-cover" />
            <div className="grid grid-cols-4 gap-2">
              {product.images.slice(1).map((src) => <a key={src} href={src} target="_blank"><img src={src} alt={product.name} className="aspect-square w-full rounded-xl object-cover" /></a>)}
            </div>
          </div>
        ) : <div className="flex aspect-square items-center justify-center rounded-2xl bg-brand-soft text-brand">{product.category}</div>}
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">{product.name}</h1>
          {product.description && <p className="whitespace-pre-line text-stone-600">{product.description}</p>}
          <AddToCart product={product} />
          {product.print && (
            <p className="rounded-xl bg-brand-soft p-3 text-sm">
              Personnalisable jusqu’à {product.print.colorsMax} couleur(s)
              {product.print.clichePrice > 0 && ` · cliché ${product.print.clichePrice} DH (première commande)`}
              {product.print.productionDays > 0 && ` · production ${product.print.productionDays} jours`}
            </p>
          )}
          <Link href={`/devis?produit=${encodeURIComponent(product.name)}`} className="btn-light w-full">Avec votre logo ? Demander un devis</Link>
        </div>
      </div>
    </>
  );
}
