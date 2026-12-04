/**
 * Runs once when the server starts and brings the database up to date:
 *  1. creates missing tables (a brand-new database, or tables added since),
 *  2. adds missing columns to existing tables (fields added since; all have defaults or allow empty),
 *  3. fills the Product table from data/catalogue.json the first time,
 *  4. gives products their ERP SKU codes (data/erp-skus.json),
 *  5. links older orders to customer records.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { db } = await import("./lib/db");
  const { DB_PROVIDER, INIT_SQL } = await import("./lib/db-init.generated");
  const mysql = DB_PROVIDER === "mysql";
  const q = (name: string) => (mysql ? `\`${name}\`` : `"${name}"`);
  try {
    const rows = await db.$queryRawUnsafe<Record<string, unknown>[]>(
      mysql
        ? "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()"
        : "SELECT name FROM sqlite_master WHERE type='table'",
    );
    const existing = new Set(rows.map((r) => String(r.name ?? r.NAME ?? r.TABLE_NAME)));
    const statements = INIT_SQL.split(/;\s*\n/).map((s) => s.replace(/^--.*$/gm, "").trim()).filter(Boolean);
    const tableOf = (s: string) => s.match(/(?:CREATE TABLE|\bON|ALTER TABLE)\s+[`"](\w+)[`"]/)?.[1];

    // 1. Missing tables.
    const todo = statements.filter((s) => {
      const t = tableOf(s);
      return t && !existing.has(t);
    });
    // One statement failing must not stop the others (or the steps below).
    let made = 0;
    for (const s of todo) {
      try { await db.$executeRawUnsafe(s); made++; }
      catch (e) { console.error(`[drinq] Could not run: ${s.slice(0, 80)}…`, e); }
    }
    if (todo.length) console.log(`[drinq] Created missing tables in ${DB_PROVIDER} (${made} of ${todo.length} statements)`);

    // 2. Missing columns on tables that already existed.
    let added = 0;
    for (const s of statements.filter((x) => x.startsWith("CREATE TABLE"))) {
      const table = tableOf(s)!;
      if (!existing.has(table)) continue;
      const cols = await db.$queryRawUnsafe<Record<string, unknown>[]>(
        mysql
          ? `SELECT column_name AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = '${table}'`
          : `PRAGMA table_info(${q(table)})`,
      );
      const have = new Set(cols.map((c) => String(c.name ?? c.NAME ?? c.COLUMN_NAME)));
      const defs = s.slice(s.indexOf("(") + 1, s.lastIndexOf(")")).split(/,\s*\n/).map((l) => l.trim());
      for (const def of defs) {
        const col = def.match(/^[`"](\w+)[`"]\s/)?.[1];
        if (!col || have.has(col) || /PRIMARY KEY|AUTOINCREMENT|AUTO_INCREMENT/i.test(def)) continue;
        try { await db.$executeRawUnsafe(`ALTER TABLE ${q(table)} ADD COLUMN ${def}`); added++; }
        catch (e) { console.error(`[drinq] Could not add ${table}.${col}`, e); }
      }
    }
    if (added) console.log(`[drinq] Added ${added} new columns`);

    // 3. First start: load the products.
    const { seedProductsIfEmpty } = await import("./lib/catalogue");
    const n = await seedProductsIfEmpty();
    if (n) console.log(`[drinq] Loaded ${n} products from data/catalogue.json`);

    // 4. Product codes from the ERP (once per version of data/erp-skus.json).
    const { applyErpSkus } = await import("./lib/erp-skus");
    const c = await applyErpSkus();
    if (c) console.log(`[drinq] Updated ${c} products to ERP SKUs`);
    const { applyProductDetails } = await import("./lib/product-details");
    const dn = await applyProductDetails();
    if (dn) console.log(`[drinq] Added details to ${dn} products`);

    // 5. Customer records for orders placed before the CRM.
    const { linkOldOrders } = await import("./lib/customers");
    const linked = await linkOldOrders();
    if (linked) console.log(`[drinq] Linked ${linked} orders to customers`);

    // 6. Terms, Privacy and Contact as editable pages (Admin → Pages), the first time.
    const { seedStarterPages } = await import("./lib/posts");
    const pages = await seedStarterPages();
    if (pages) console.log(`[drinq] Created ${pages} starter pages`);
  } catch (e) {
    console.error("[drinq] Database not ready:", e);
  }
}
