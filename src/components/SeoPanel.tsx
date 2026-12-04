"use client";
import { useEffect, useRef, useState } from "react";
import { productChecks, productDescription, productTitle } from "@/lib/seo";

type Init = { seoTitle: string; seoDescription: string; focusKeyword: string; noindex: boolean; slug?: string; image: string };

/**
 * SEO box on the product form (like Yoast in WordPress): Google preview, counters and a checklist.
 * Reads the product's name, price and description from the same form as you type.
 */
export function SeoPanel({ init, titleSuffix }: { init: Init; titleSuffix: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [f, setF] = useState({ name: "", price: 0, description: "", inStock: true });
  const [seo, setSeo] = useState({ seoTitle: init.seoTitle, seoDescription: init.seoDescription, focusKeyword: init.focusKeyword, noindex: init.noindex });

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      const fd = new FormData(form);
      setF({
        name: String(fd.get("name") ?? ""),
        price: Math.round(parseFloat(String(fd.get("price") ?? "0")) * 100) || 0,
        description: String(fd.get("description") ?? ""),
        inStock: fd.get("inStock") === "on",
      });
    };
    read();
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, []);

  const p = { ...f, ...seo, brand: "", size: "", image: init.image };
  const title = productTitle(p, { titleSuffix });
  const desc = productDescription(p);
  const { label, checks } = productChecks(p, { titleSuffix });
  const set = (k: keyof typeof seo) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setSeo({ ...seo, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const bar = (n: number, max: number) => <span className="sbar"><i style={{ width: `${Math.min(100, (n / max) * 100)}%`, background: n > max ? "var(--red)" : "var(--green)" }} /></span>;

  return (
    <div className="panel seop" ref={ref} id="seo">
      <h2>SEO <span className={`sscore s-${label.replace(/\s/g, "")}`}>{label}</span></h2>
      <div className="serp">
        <small>drinq.sg › p › {init.slug ?? "new-product"}</small>
        <b>{title}</b>
        <p>{desc}</p>
      </div>
      <div className="field"><label htmlFor="focusKeyword">Focus keyword</label>
        <input id="focusKeyword" name="focusKeyword" value={seo.focusKeyword} onChange={set("focusKeyword")} placeholder="e.g. chivas regal 12 singapore" /></div>
      <div className="field"><label htmlFor="seoTitle">SEO title · {title.length} of about 60 characters</label>
        <input id="seoTitle" name="seoTitle" value={seo.seoTitle} onChange={set("seoTitle")} placeholder={`Automatic: ${productTitle({ ...p, seoTitle: "" }, { titleSuffix })}`} />{bar(title.length, 65)}</div>
      <div className="field"><label htmlFor="seoDescription">Meta description · {desc.length} of about 155</label>
        <textarea id="seoDescription" name="seoDescription" rows={3} value={seo.seoDescription} onChange={set("seoDescription")} placeholder="Automatic from the description. Write your own to stand out in Google." />{bar(desc.length, 160)}</div>
      <label className="agree"><input type="checkbox" className="check" name="noindex" checked={seo.noindex} onChange={set("noindex")} /><span>Hide this product from Google</span></label>
      <ul className="schecks">
        {checks.map((c, i) => <li key={i} className={c.ok ? "ok" : c.warn ? "warn" : "bad"}>{c.text}</li>)}
      </ul>
    </div>
  );
}
