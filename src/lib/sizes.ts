/**
 * What one bottle or can holds, whatever the pack, written one way so the same amount is one choice:
 * "24 × 330ml" → "330ml", "70cl" → "700ml", "1000ml" / "1 L" / "100cl" → "1L", "1.5 l" → "1.5L", "1000g" → "1kg".
 */
export function volumeOf(size: string) {
  const m = size.match(/([\d.]+)\s*(ml|cl|l|kg|g)\s*$/i);
  if (!m) return size.trim();
  const n = Number(m[1]), u = m[2].toLowerCase();
  if (!(n > 0)) return size.trim();
  const tidy = (x: number) => String(Math.round(x * 1000) / 1000);
  if (u === "ml" || u === "cl" || u === "l") {
    const ml = n * (u === "l" ? 1000 : u === "cl" ? 10 : 1);
    return ml >= 1000 ? `${tidy(ml / 1000)}L` : `${tidy(ml)}ml`;
  }
  const g = n * (u === "kg" ? 1000 : 1);
  return g >= 1000 ? `${tidy(g / 1000)}kg` : `${tidy(g)}g`;
}

/** How much a volume is, in ml (drinks) or g (food), for sorting. 1L = 1000ml. */
function amount(v: string): [kind: number, n: number] {
  const m = v.match(/^([\d.]+)(ml|cl|L|l|kg|g)$/);
  if (!m) return [2, 0];
  const n = Number(m[1]), u = m[2].toLowerCase();
  if (u === "ml") return [0, n];
  if (u === "cl") return [0, n * 10];
  if (u === "l") return [0, n * 1000];
  return [1, u === "kg" ? n * 1000 : n];
}

/** Smallest to largest: drinks first (by ml), then food (by g), then anything else A–Z. */
export function bySize(a: string, b: string) {
  const [ka, na] = amount(a), [kb, nb] = amount(b);
  return ka - kb || na - nb || a.localeCompare(b);
}
