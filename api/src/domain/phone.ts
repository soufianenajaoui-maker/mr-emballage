/** Normalises Moroccan numbers to 0XXXXXXXXX. Returns null when invalid. */
export function normalizePhone(input: string): string | null {
  let d = String(input ?? '').replace(/[^\d+]/g, '');
  d = d.replace(/^(\+|00)212/, '0').replace(/^212(?=[5-7]\d{8}$)/, '0').replace(/^00/, '0');
  if (/^[5-7]\d{8}$/.test(d)) d = '0' + d; // Excel drops the leading zero
  return /^0[5-7]\d{8}$/.test(d) ? d : null;
}
