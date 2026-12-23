'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BasketIcon } from './icons';
import { api } from '@/lib/api';
import { useCart } from '@/lib/cart';
import { dh } from '@/lib/labels';
import { unitPrice, type ShopProduct } from '@/lib/shop';

/** Basket button of the shop header, with the number of lines and the amount (prices from the server). */
export function CartLink() {
  const lines = useCart();
  const n = lines?.length ?? 0;
  const [products, setProducts] = useState<ShopProduct[]>([]);
  useEffect(() => {
    if (n) api<ShopProduct[]>('/shop/products').then(setProducts).catch(() => {});
  }, [n]);
  const total = (lines ?? []).reduce((sum, l) => {
    const v = products.find((p) => p.id === l.productId)?.variants.find((x) => x.id === l.variantId);
    return sum + (v ? l.qty * unitPrice(v.tiers, l.qty) : 0);
  }, 0);

  return (
    <Link href="/panier" aria-label={`Panier (${n})`} className="flex items-center gap-2">
      <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-stone-100">
        <BasketIcon />
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-bright px-1 text-xs font-bold text-white">{n}</span>
      </span>
      <span className="hidden text-left leading-tight sm:block">
        <span className="block text-xs uppercase text-stone-500">Prix total</span>
        <b>{dh(total)}</b>
      </span>
    </Link>
  );
}
