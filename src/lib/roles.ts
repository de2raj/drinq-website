/** Admin roles, like WordPress's: each one opens some parts of admin. The dashboard is open to everyone. */
export type Area = "orders" | "products" | "customers" | "content" | "seo" | "emails" | "reports" | "settings" | "users";
export type Role = "admin" | "manager" | "staff" | "writer";

export const AREAS: Record<Role, Area[]> = {
  admin: ["orders", "products", "customers", "content", "seo", "emails", "reports", "settings", "users"],
  manager: ["orders", "products", "customers", "content", "seo", "emails", "reports"],
  staff: ["orders", "customers"],
  writer: ["content", "seo"],
};

export const ROLE_INFO: Record<Role, { label: string; text: string }> = {
  admin: { label: "Administrator", text: "Everything, including settings, users and the activity log." },
  manager: { label: "Shop manager", text: "Orders, products, discount codes, reviews, customers, pages, blog, SEO, emails and reports. Not settings or users." },
  staff: { label: "Shop staff", text: "Orders and customers only." },
  writer: { label: "Writer", text: "Pages, blog, media, menus and SEO only." },
};

export const can = (role: Role, area: Area) => AREAS[role]?.includes(area) ?? false;

/** Which area an admin address belongs to (null = open to everyone signed in). */
export function areaOf(path: string): Area | null {
  const p = path.replace(/^\/admin/, "").split("/")[1] ?? "";
  const map: Record<string, Area> = {
    orders: "orders", products: "products", customers: "customers", coupons: "products", reviews: "products", import: "products", reports: "reports",
    pages: "content", posts: "content", media: "content", menus: "content",
    seo: "seo", emails: "emails", settings: "settings", users: "users", activity: "users",
  };
  return map[p] ?? null;
}
