import { searchIndex } from "@/lib/catalogue";
import { searchPanel } from "@/lib/search-panel";

export const dynamic = "force-dynamic";
/** Everything the header search needs, fetched once when the search bar is first clicked. */
export async function GET() {
  const [items, panel] = await Promise.all([searchIndex(), searchPanel()]);
  return Response.json({ items, panel }, { headers: { "Cache-Control": "public, max-age=60" } });
}
