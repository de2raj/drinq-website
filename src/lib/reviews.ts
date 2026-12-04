import "server-only";
import { db } from "./db";

export type ShownReview = { id: number; name: string; rating: number; title: string; body: string; verified: boolean; reply: string; date: string };

/** Approved reviews for a product, newest first, with the average. */
export async function productReviews(productId: string) {
  const rows = await db.review.findMany({ where: { productId, status: "approved" }, orderBy: { createdAt: "desc" }, take: 50 }).catch(() => []);
  const count = rows.length;
  const average = count ? Math.round((rows.reduce((a, r) => a + r.rating, 0) / count) * 10) / 10 : 0;
  const list: ShownReview[] = rows.map((r) => ({
    id: r.id, name: r.name, rating: r.rating, title: r.title, body: r.body ?? "", verified: r.verified, reply: r.reply ?? "",
    date: r.createdAt.toLocaleDateString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", year: "numeric" }),
  }));
  return { count, average, list };
}

/** Schema.org rating data for Google (stars in search results). */
export function reviewJsonLd(r: Awaited<ReturnType<typeof productReviews>>) {
  if (!r.count) return {};
  return {
    aggregateRating: { "@type": "AggregateRating", ratingValue: r.average, reviewCount: r.count, bestRating: 5, worstRating: 1 },
    review: r.list.slice(0, 5).map((x) => ({
      "@type": "Review", author: { "@type": "Person", name: x.name }, reviewRating: { "@type": "Rating", ratingValue: x.rating, bestRating: 5 },
      ...(x.title ? { name: x.title } : {}), ...(x.body ? { reviewBody: x.body } : {}),
    })),
  };
}
