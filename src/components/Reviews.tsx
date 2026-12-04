import type { ShownReview } from "@/lib/reviews";
import { ReviewForm } from "./ReviewForm";

export const Stars = ({ n, size = 16 }: { n: number; size?: number }) => (
  <span className="stars" style={{ fontSize: size }} aria-label={`${n} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => <i key={i} className={n >= i - 0.25 ? "on" : n >= i - 0.75 ? "half" : ""}>★</i>)}
  </span>
);

/** Product page: approved reviews, the average and the "write a review" form. */
export function Reviews({ productId, productName, count, average, list, memberName }: {
  productId: string; productName: string; count: number; average: number; list: ShownReview[]; memberName: string;
}) {
  return (
    <section className="reviews" id="reviews">
      <div className="rhead">
        <h2>Reviews</h2>
        {count > 0 ? <p><Stars n={average} size={20} /> <b>{average.toFixed(1)}</b> out of 5 · {count} review{count === 1 ? "" : "s"}</p> : <p>No reviews yet. Be the first to tell others what you think.</p>}
      </div>
      <div className="rgrid">
        <div className="rlist">
          {list.map((r) => (
            <article key={r.id} className="rev">
              <Stars n={r.rating} />
              {r.title && <h3>{r.title}</h3>}
              <p>{r.body}</p>
              <small><b>{r.name}</b>{r.verified && <span className="vbuy">✓ Verified buyer</span>} · {r.date}</small>
              {r.reply && <div className="rreply"><b>DRINQ replied:</b> {r.reply}</div>}
            </article>
          ))}
        </div>
        <ReviewForm productId={productId} productName={productName} defaultName={memberName} />
      </div>
    </section>
  );
}
