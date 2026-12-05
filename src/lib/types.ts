export type Product = {
  id: string;
  sku: string;
  slug: string;
  name: string;
  brand: string;
  size: string;
  price: number; // cents
  was: number; // cents (regular price)
  categories: string[];
  image: string;
  thumb: string;
  inStock: boolean;
  active: boolean;
  rank: number;
  description: string;
  tastingNotes: string;
  origin: string;
  abv: number | null;
  giftBox: boolean;
  specs: [string, string][]; // other characteristics, e.g. ["Colour", "Golden Yellow"]
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  noindex: boolean;
};

/** What a product card / list needs (kept small for the browser). */
export type ProductLite = Pick<Product, "id" | "slug" | "name" | "brand" | "size" | "price" | "was" | "thumb" | "inStock" | "rank">;

export type Sub = { name: string; slug: string; cats: string[]; hidden?: boolean };
export type Section = {
  name: string; slug: string; blurb: string; cats: string[]; subs: Sub[]; deal?: boolean;
  hidden?: boolean; // left out of the menu, homepage and its page (set in Admin → Products → Categories)
  pic?: string; // picture link for the menu and "Shop by type" tile
  picProduct?: string; // or this product's photo (slug); blank both = first product in stock
  brands?: string[]; // brands in the menu's "Top brands" column, in this order; none = the 7 with most products
  third?: "sizes" | "prices" | "none"; // the menu's third column: popular sizes (default), price ranges, or nothing
};
