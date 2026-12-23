export interface Tier { qty: number; unitPrice: number }

/** Unit price of the highest tier reached; below the first tier, the first tier applies. */
export function unitPriceFor(tiers: Tier[], qty: number): number {
  const sorted = [...tiers].sort((a, b) => a.qty - b.qty);
  let price = sorted[0]?.unitPrice ?? 0;
  for (const t of sorted) if (qty >= t.qty) price = t.unitPrice;
  return price;
}

export const money = (n: number) => Math.round(n * 100) / 100;

/** Online-shop delivery fee; 0 while the admin has not set one. */
export function shippingFeeFor(city: string, fees: { feeCasa: number | null; feeOther: number | null }): number {
  const casa = /^(casa|casablanca|dar ?el ?beida|الدار البيضاء)$/i.test(city.trim());
  return (casa ? fees.feeCasa : fees.feeOther) ?? 0;
}

export function orderTotal(items: { qty: number; unitPrice: number }[], shippingFee = 0, discount = 0): number {
  const sub = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  return money(Math.max(0, sub + shippingFee - discount));
}
