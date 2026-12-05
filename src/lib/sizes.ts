/** "24 × 330ml" → "330ml", "1.5 L" → "1.5L": what one bottle or can holds, whatever the pack. */
export function volumeOf(size: string) {
  const m = size.match(/([\d.]+)\s*(ml|cl|l|kg|g)\s*$/i);
  if (!m) return size.trim();
  const u = m[2].toLowerCase();
  return `${m[1]}${u === "l" ? "L" : u}`;
}
