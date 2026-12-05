/**
 * Tasting notes as stored ("Nose: honey, vanilla" one per line), tidied for showing and for writing prose.
 * Fixes the label and spelling slips that came in with the product data.
 */
const TYPOS: [RegExp, string][] = [
  [/\bapplies\b/gi, "apples"], [/\bbutterscoth\b/gi, "butterscotch"], [/\bcirt?rus\b/gi, "citrus"], [/\bclovs\b/gi, "cloves"],
  [/\bcofee\b/gi, "coffee"], [/\bcoridander\b/gi, "coriander"], [/\bdessicated\b/gi, "desiccated"], [/\blingerin\b/gi, "lingering"],
  [/\bvelvert\b/gi, "velvet"], [/\bhobs\b/gi, "hops"], [/\bsmokey\b/gi, "smoky"],
];
const LABELS: [RegExp, string][] = [[/^fin\w*$/i, "Finish"], [/^nose$/i, "Nose"], [/^(taste|palate)$/i, "Taste"]];

export const fixSpelling = (s: string) => TYPOS.reduce((t, [re, to]) => t.replace(re, (m) => (m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to)), s);

/** ["Nose", "Honey, vanilla"] pairs; a line without a label gets "". */
export function parseNotes(raw: string): [string, string][] {
  return raw.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^([A-Za-z ]{2,20}):\s*(.+)$/);
    if (!m) return ["", fixSpelling(l)];
    const label = LABELS.find(([re]) => re.test(m[1].trim()))?.[1] ?? m[1].trim();
    return [label, fixSpelling(m[2].trim())];
  });
}

// Words that keep their capital letter inside a sentence.
const PROPER = new Set(("Islay Speyside Highland Highlands Lowland Scotch Scottish Irish American Japanese French Spanish Italian Mexican Caribbean " +
  "Jamaican Cognac Armagnac Champagne Madeira Oloroso PX Pedro Ximenez Ximénez Sauternes Mizunara Bourbon Tennessee Christmas Earl Grey " +
  "Mediterranean Asian Williams Daniel's Jack Coca Cola Sakura Yuzu Amaretto Grand Marnier Cointreau Kentucky Rioja Port").split(" "));

/** "Honey, Oak, Notes of Raisins" → "honey, oak, notes of raisins": sentence case for use mid-sentence. */
function lower(v: string) {
  return v.split(/(\s+)/).map((w) => {
    const bare = w.replace(/[^A-Za-zÀ-ÿ']/g, "");
    if (!bare || PROPER.has(bare) || (bare.length > 1 && bare === bare.toUpperCase())) return w;
    return w[0] === w[0].toUpperCase() ? w[0].toLowerCase() + w.slice(1) : w;
  }).join("");
}

const tidy = (v: string, drop: RegExp) =>
  lower(v.replace(/\s+/g, " ").replace(/[.;,\s]+$/, "").replace(drop, "").trim())
    .replace(/^(?:aromas?|notes?|flavou?rs?) of\s+/i, "");

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const FINISH_START = /^(long|short|medium|smooth|clean|crisp|dry|warm|light|rich|sweet|soft|lingering|refreshing|creamy|velvety|mellow|bright|spicy|fresh|silky|round|elegant|lively|pleasant|delicate|bold|persistent|gentle|subtle|balanced|lasting|long-lasting|medium-lasting|quick|bitter|slightly|lightly|pleasantly|fruity|nutty|zesty|juicy|full|tart|tangy|cool|cooling|peppery|savoury|oaky|woody|mineral|cozy|cosy|very|good|moderate|extended)\b/i;

/** A short paragraph in plain sentences from the tasting notes, or "" when there are none worth writing up. */
export function notesProse(raw: string) {
  const n = Object.fromEntries(parseNotes(raw).filter(([k]) => k)) as Record<string, string | undefined>;
  const nose = n.Nose ? tidy(n.Nose, /\s+(?:aromas?|fragrance|nose)$/i) : "";
  const taste = n.Taste ? tidy(n.Taste, /\s+(?:flavou?rs?|taste)$/i) : "";
  const fin = n.Finish ? tidy(n.Finish, /^the finish is\s+/i) : "";
  if (!nose && !taste) return "";
  const out: string[] = [];
  if (nose && taste) out.push(`On the nose, ${nose}. On the palate, ${taste}.`);
  else out.push(nose ? `On the nose, ${nose}.` : `On the palate, ${taste}.`);
  if (fin) {
    if (/\bfinish\b/i.test(fin)) out.push(`${cap(fin)}.`);
    else if (FINISH_START.test(fin)) out.push(`The finish is ${fin}.`);
    else out.push(`To finish, ${fin}.`);
  }
  return out.join(" ").replace(/\.\./g, ".");
}
