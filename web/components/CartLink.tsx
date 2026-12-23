'use client';
import Link from 'next/link';
import { useCart } from '@/lib/cart';

export function CartLink() {
  const n = useCart()?.length ?? 0;
  return <Link href="/panier" className="btn !py-2">Panier{n > 0 && ` (${n})`}</Link>;
}
