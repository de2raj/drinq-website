"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { saveProduct, type ProductFormState } from "@/app/admin/products/actions";
import { prepare } from "@/lib/photo";
import { SeoPanel } from "./SeoPanel";

type Group = { section: string; items: { value: string; label: string; depth?: number; note?: string }[] };
export type ProductInit = {
  id?: string; name: string; brand: string; size: string; sku: string;
  price: string; was: string; categories: string[]; inStock: boolean; active: boolean; image: string; slug?: string;
  description: string; tastingNotes: string; origin: string; abv: string; giftBox: boolean;
  seoTitle: string; seoDescription: string; focusKeyword: string; noindex: boolean;
};

export function ProductForm({ init, groups, returnTo, titleSuffix }: { init: ProductInit; groups: Group[]; returnTo: string; titleSuffix: string }) {
  const [state, action, pending] = useActionState<ProductFormState, FormData>(saveProduct, { errors: {} });
  const v = { ...init, ...(state.values ?? {}) } as ProductInit;
  const [preview, setPreview] = useState(init.image);
  const photo = useRef<File | null>(null);
  const e = state.errors;

  return (
    <form
      className="pform"
      action={(fd) => {
        fd.delete("photo");
        if (photo.current) fd.set("photo", photo.current);
        return action(fd);
      }}
    >
      {init.id && <input type="hidden" name="id" value={init.id} />}
      <input type="hidden" name="returnTo" value={returnTo} />
      {e.form && <div className="notice bad">{e.form}</div>}
      {Object.keys(e).length > 0 && !e.form && <div className="notice bad">Please fix the highlighted fields below. Nothing has been lost.</div>}

      <div className="pgrid">
        <div>
          <div className="panel">
            <h2>Details</h2>
            <div className="fields">
              <div className={`field full ${e.name ? "bad" : ""}`}>
                <label htmlFor="name">Product name</label>
                <input id="name" name="name" defaultValue={v.name} required maxLength={200} />
                {e.name && <div className="err">{e.name}</div>}
              </div>
              <div className="field"><label htmlFor="brand">Brand</label><input id="brand" name="brand" defaultValue={v.brand} maxLength={100} /></div>
              <div className="field"><label htmlFor="size">Size</label><input id="size" name="size" defaultValue={v.size} maxLength={50} /></div>
              <div className={`field ${e.price ? "bad" : ""}`}>
                <label htmlFor="price">Selling price ($)</label>
                <input id="price" name="price" defaultValue={v.price} inputMode="decimal" required />
                {e.price && <div className="err">{e.price}</div>}
              </div>
              <div className={`field ${e.was ? "bad" : ""}`}>
                <label htmlFor="was">Usual price ($)</label>
                <input id="was" name="was" defaultValue={v.was} inputMode="decimal" />
                {e.was && <div className="err">{e.was}</div>}
              </div>
              <div className="field"><label htmlFor="sku">ERP SKU (e.g. WHS-CREG-700-01)</label><input id="sku" name="sku" defaultValue={v.sku} maxLength={50} /></div>
            </div>
          </div>

          <div className="panel">
            <h2>Product details</h2>
            <div className="fields">
              <div className="field"><label htmlFor="origin">Country of origin</label><input id="origin" name="origin" defaultValue={v.origin} placeholder="e.g. Scotland, Speyside" maxLength={80} /></div>
              <div className="field"><label htmlFor="abv">Alcohol % (ABV)</label><input id="abv" name="abv" defaultValue={v.abv} inputMode="decimal" placeholder="e.g. 40" />{e.abv && <div className="err">{e.abv}</div>}</div>
              <div className="field full"><label htmlFor="description">Description</label><textarea id="description" name="description" rows={5} defaultValue={v.description} placeholder="A few sentences about the drink. Leave a blank line between paragraphs." /></div>
              <div className="field full"><label htmlFor="tastingNotes">Tasting notes (one per line)</label><textarea id="tastingNotes" name="tastingNotes" rows={4} defaultValue={v.tastingNotes} placeholder={"Nose: honey, vanilla, ripe pear\nPalate: creamy, toffee, oak\nFinish: long, gently spiced"} /></div>
            </div>
            <label className="agree" style={{ marginTop: 14 }}><input type="checkbox" className="check" name="giftBox" defaultChecked={v.giftBox} /><span>Comes in a gift box</span></label>
          </div>

          <SeoPanel init={{ seoTitle: v.seoTitle, seoDescription: v.seoDescription, focusKeyword: v.focusKeyword, noindex: v.noindex, slug: init.slug, image: init.image }} titleSuffix={titleSuffix} />

          <div className={`panel ${e.categories ? "badp" : ""}`}>
            <h2>Categories</h2>
            <p className="small cgintro">Tick where this product shows in the shop. Laid out like the shop&apos;s menu; change the menu in Products → Categories.</p>
            {e.categories && <div className="err" style={{ marginBottom: 10 }}>{e.categories}</div>}
            <div className="cgroups">
              {groups.map((g) => (
                <fieldset key={g.section}>
                  <legend>{g.section}</legend>
                  {g.items.map((it, i) => it.value ? (
                    <label key={it.value} style={{ paddingLeft: (it.depth ?? 0) * 22 }}>
                      <input type="checkbox" className="check" name="categories" value={it.value} defaultChecked={v.categories.includes(it.value)} />
                      <span>{it.label}{it.note && <small>{it.note}</small>}</span>
                    </label>
                  ) : <b key={`h${i}`} className="cghead" style={{ paddingLeft: (it.depth ?? 0) * 22 }}>{it.label}</b>)}
                  {!g.items.length && <small className="cgnone">Nothing to tick yet</small>}
                </fieldset>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className={`panel ${e.photo ? "badp" : ""}`}>
            <h2>Photo</h2>
            <div className="ppic checker">{preview ? <img src={preview} alt="" /> : <span>No photo yet</span>}</div>
            <label className="btn btn-sm btn-line upl">
              {preview ? "Change photo" : "Upload photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (ev) => {
                const f = ev.target.files?.[0];
                if (!f) return;
                const small = await prepare(f);
                photo.current = small;
                setPreview(URL.createObjectURL(small));
              }} />
            </label>
            {e.photo && <div className="err">{e.photo}</div>}
            <p className="small" style={{ marginTop: 10 }}>Best size: <b>1200 × 1400 px</b> (portrait, 6:7). Bottle centred, filling about 90% of the height, plain background (it&apos;s removed automatically). JPG, PNG or WebP.</p>
          </div>

          <div className="panel">
            <h2>In the shop</h2>
            <label className="agree"><input type="checkbox" className="check" name="inStock" defaultChecked={v.inStock} />In stock</label>
            <label className="agree" style={{ marginTop: 12 }}><input type="checkbox" className="check" name="active" defaultChecked={v.active} />Shown in the shop</label>
            {init.slug && <p className="hint" style={{ marginTop: 14 }}>Shop page: <a className="u" href={`/p/${init.slug}`} target="_blank" rel="noopener">/p/{init.slug}</a></p>}
          </div>

          <div className="pbtns">
            <button className="btn btn-block" disabled={pending}>{pending ? "Saving…" : init.id ? "Save changes" : "Add product"}</button>
            <Link className="btn btn-block btn-line" href={returnTo}>Cancel</Link>
          </div>
        </div>
      </div>
    </form>
  );
}
