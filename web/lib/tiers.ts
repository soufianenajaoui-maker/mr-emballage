/** "50:3,5 ; 100:3" → price tiers (the decimal comma is accepted). */
export function parseTiers(text: string) {
  return text.split(';').filter((p) => p.trim()).map((p) => {
    const [qty, price] = p.split(':').map((x) => Number(x?.trim().replace(',', '.') || NaN));
    return { qty, unitPrice: price };
  });
}
