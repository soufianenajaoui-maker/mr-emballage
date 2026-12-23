'use client';
import { useEffect, useState } from 'react';

// Only references and quantities are stored: prices always come from the server.
export interface CartLine { productId: string; variantId: string; qty: number }
const KEY = 'cart';

function read(): CartLine[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); }
  catch { return []; }
}

export function writeCart(lines: CartLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event('cart'));
}

export function addToCart(line: CartLine) {
  const lines = read();
  const existing = lines.find((l) => l.variantId === line.variantId);
  if (existing) existing.qty += line.qty;
  else lines.push(line);
  writeCart(lines);
}

export function useCart() {
  const [lines, setLines] = useState<CartLine[] | null>(null);
  useEffect(() => {
    const sync = () => setLines(read());
    sync();
    window.addEventListener('cart', sync);
    return () => window.removeEventListener('cart', sync);
  }, []);
  return lines;
}
