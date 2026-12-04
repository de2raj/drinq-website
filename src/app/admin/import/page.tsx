/* eslint-disable @next/next/no-html-link-for-pages -- these are CSV downloads, not pages */
import type { Metadata } from "next";
import { ImportForm } from "@/components/ImportForm";
import { todaySG } from "@/lib/delivery";
import { can } from "@/lib/roles";
import { currentStaff } from "@/lib/staff";

export const metadata: Metadata = { title: "Import / export" };

export default async function ImportExport() {
  const me = (await currentStaff())!;
  const today = todaySG();
  const monthStart = today.slice(0, 8) + "01";
  return (
    <div className="wrap admin">
      <h2 className="display atitle">Import / export</h2>
      <div className="pgrid">
        <div>
          <section className="panel">
            <h2>Update products from a spreadsheet</h2>
            <p>The quickest way to change many prices or stock levels at once:</p>
            <ol className="steps">
              <li><a className="u" href="/admin/export/products">Download the products CSV</a> and open it in Excel or Google Sheets.</li>
              <li>Change prices, usual prices, in stock / shown (yes or no), names or categories. Keep the <b>id</b> column; delete rows you don&apos;t want to touch.</li>
              <li>Save as CSV and upload it here. Tick &quot;Only check&quot; first to see what would change.</li>
            </ol>
            <ImportForm />
          </section>
        </div>
        <aside>
          <section className="panel">
            <h2>Export</h2>
            <div className="qlinks" style={{ flexDirection: "column", alignItems: "stretch" }}>
              <a className="btn btn-sm btn-line" href="/admin/export/products">Products (CSV)</a>
              {can(me.role, "customers") && <a className="btn btn-sm btn-line" href="/admin/export/customers">Customers (CSV)</a>}
            </div>
            {can(me.role, "orders") && (
              <form action="/admin/export/orders" method="get" style={{ marginTop: 16 }}>
                <h3 style={{ marginBottom: 8 }}>Orders (CSV)</h3>
                <div className="field"><label htmlFor="e-from">From</label><input id="e-from" type="date" name="from" defaultValue={monthStart} /></div>
                <div className="field"><label htmlFor="e-to">To</label><input id="e-to" type="date" name="to" defaultValue={today} /></div>
                <button className="btn btn-sm">Download orders</button>
              </form>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
