export interface Tier { qty: number; unitPrice: number }
export interface ShopVariant { id: string; sku: string; size: string; material: string; color: string; tiers: Tier[]; inStock: boolean; packSize: number }
export interface ShopProduct { id: string; name: string; category: string; description: string; images: string[]; slug: string; isNew?: boolean; seoTitle: string; seoDescription: string; print: { colorsMax: number; clichePrice: number; productionDays: number } | null; variants: ShopVariant[] }
export interface ShopSettings { feeCasa: number | null; feeOther: number | null; whatsapp: string }

/** Server-side read of the public API (used by the shop pages). Returns null when unavailable. */
export async function shopFetch<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${process.env.API_URL || 'http://localhost:4000'}/api/shop${path}`, { cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** Public contact details of the shop. */
export const CONTACT = { phone: '+212 6 61 68 89 29', email: 'contact@mremballage.ma' };

export const optionLabel = (v: ShopVariant) => [v.size, v.material, v.color].filter(Boolean).join(' · ') || v.sku;
export const unitPrice = (tiers: Tier[], qty: number) => tiers.reduce((p, t) => (qty >= t.qty ? t.unitPrice : p), tiers[0]?.unitPrice ?? 0);
export const waLink = (number: string) => `https://wa.me/${number.replace(/\D/g, '').replace(/^0/, '212')}`;
