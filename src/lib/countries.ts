/**
 * Country of origin as typed on a product ("Scotland, Speyside"): the country, an optional region after the comma,
 * and the country's flag (SVGs in /public/flags, from the MIT-licensed flag-icons set).
 */

/** "Scotland, Speyside" → { country: "Scotland", region: "Speyside" }. Stray HTML from imports is dropped. */
export function splitOrigin(origin?: string) {
  const clean = (origin ?? "").replace(/<[^>]*>?/g, "").replace(/\s+/g, " ").trim();
  const [country = "", ...rest] = clean.split(",").map((s) => s.trim());
  return { country, region: rest.filter(Boolean).join(", ") };
}

// Names people type that the standard list spells differently.
const ALIAS: Record<string, string> = {
  scotland: "gb-sct", england: "gb-eng", wales: "gb-wls", "northern ireland": "gb-nir",
  uk: "gb", "united kingdom": "gb", "great britain": "gb", britain: "gb", usa: "us", "united states of america": "us", america: "us",
  korea: "kr", "republic of korea": "kr", "czech republic": "cz", holland: "nl", "the netherlands": "nl",
  "trinidad & tobago": "tt", "trinidad and tobago": "tt", "ivory coast": "ci", russia: "ru", turkey: "tr", vietnam: "vn",
  "hong kong": "hk", macau: "mo", taiwan: "tw", "south africa": "za", "new zealand": "nz", "puerto rico": "pr",
};

// Two-letter codes we have a flag for (public/flags). A name the standard list gives two codes (Germany: DD and DE,
// United Kingdom: GB and UK) takes the one with a flag.
const HAVE = new Set("ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cp cr cu cv cw cx cy cz de dg dj dk dm do dz ec ee eg eh er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu ic id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pc pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug um un us uy uz va vc ve vg vi vn vu wf ws xk xx ye yt za zm zw".split(" "));

let byName: Map<string, string> | null = null;
function names() {
  if (byName) return byName;
  byName = new Map();
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const n = dn.of(code);
      const k = n?.toLowerCase(), c = code.toLowerCase();
      if (k && n !== code && HAVE.has(c) && !byName.has(k)) byName.set(k, c);
    }
  } catch { /* old browser: aliases only */ }
  return byName;
}

/** The flag picture for a country name, or "" when we don't know it. */
export function flagOf(country: string) {
  const k = country.trim().toLowerCase();
  if (!k) return "";
  const code = ALIAS[k] ?? names().get(k) ?? names().get(k.replace(/^the /, ""));
  return code ? `/flags/${code}.svg` : "";
}
