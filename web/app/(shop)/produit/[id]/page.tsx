import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddToCart } from '@/components/AddToCart';
import { shopFetch, type ShopProduct } from '@/lib/shop';

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const product = await shopFetch<ShopProduct>(`/products/${encodeURIComponent((await params).id)}`);
  if (!product) notFound();
  return (
    <>
      <Link href="/" className="text-sm font-semibold text-brand">← Catalogue</Link>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {product.image
          ? <img src={product.image} alt={product.name} className="w-full rounded-2xl bg-white object-cover" />
          : <div className="flex aspect-square items-center justify-center rounded-2xl bg-brand-soft text-brand">{product.category}</div>}
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">{product.name}</h1>
          {product.description && <p className="whitespace-pre-line text-stone-600">{product.description}</p>}
          <AddToCart product={product} />
          <Link href={`/devis?produit=${encodeURIComponent(product.name)}`} className="btn-light w-full">Avec votre logo ? Demander un devis</Link>
        </div>
      </div>
    </>
  );
}
