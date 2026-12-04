"use client";
import { useActionState, useState } from "react";
import { submitReview, type ReviewState } from "@/app/(shop)/p/[slug]/actions";

export function ReviewForm({ productId, productName, defaultName }: { productId: string; productName: string; defaultName: string }) {
  const [state, action, busy] = useActionState<ReviewState, FormData>(submitReview, {});
  const [rating, setRating] = useState(0);
  if (state.ok) return <div className="rform"><h3>Thank you!</h3><p>Your review will appear here once we&apos;ve checked it.</p></div>;
  return (
    <form action={action} className="rform">
      <h3>Review {productName}</h3>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating || ""} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      <div className="rpick" role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} className={rating >= i ? "on" : ""} onClick={() => setRating(i)}>★</button>
        ))}
      </div>
      <div className="field"><label htmlFor="r-name">Your name</label><input id="r-name" name="name" defaultValue={defaultName} maxLength={60} required /></div>
      <div className="field"><label htmlFor="r-title">Headline (optional)</label><input id="r-title" name="title" maxLength={100} placeholder="e.g. Smooth and easy to drink" /></div>
      <div className="field"><label htmlFor="r-body">Your review</label><textarea id="r-body" name="body" rows={4} maxLength={2000} required placeholder="What did you like? Who would you recommend it to?" /></div>
      {state.error && <div className="err">{state.error}</div>}
      <button className="btn btn-sm" disabled={busy}>{busy ? "Sending…" : "Send review"}</button>
      <p className="small" style={{ marginTop: 8 }}>Reviews are checked before they appear.</p>
    </form>
  );
}
