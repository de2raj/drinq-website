import { getSetting } from "@/lib/settings";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/ProductForm";
import { categoryGroups } from "@/lib/admin-products";
import { getSections } from "@/lib/categories";
import { db } from "@/lib/db";
import { decode } from "@/lib/text";

export const metadata: Metadata = { title: "Edit product", robots: { index: false } };
export const dynamic = "force-dynamic";
const dollars = (c: number) => (c / 100).toFixed(2);

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const rt = String((await searchParams).returnTo ?? "");
  const p = await db.product.findUnique({ where: { id } });
  if (!p) notFound();
  return (
    <div className="wrap admin">
      <h2 className="display atitle">Edit product</h2>
      <ProductForm
        returnTo={rt.startsWith("/admin/products") ? rt : "/admin/products"}
        groups={categoryGroups(await getSections(true))}
        titleSuffix={(await getSetting("seo")).titleSuffix}
        init={{
          id: p.id, slug: p.slug, name: decode(p.name), brand: decode(p.brand), size: p.size, sku: p.sku,
          description: p.description ?? "", tastingNotes: p.tastingNotes ?? "", origin: p.origin, abv: p.abv == null ? "" : String(p.abv), giftBox: p.giftBox,
          seoTitle: p.seoTitle, seoDescription: p.seoDescription ?? "", focusKeyword: p.focusKeyword, noindex: p.noindex,
          price: dollars(p.price), was: p.was > p.price ? dollars(p.was) : "",
          categories: p.categories ? p.categories.split("|") : [], inStock: p.inStock, active: p.active, image: p.image,
        }}
      />
    </div>
  );
}
