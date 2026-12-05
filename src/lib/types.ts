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
export type ProductLite = Pick<Product, "id" | "slug" | "name" | "brand" | "size" | "price" | "was" | "thumb" | "inStock" | "rank">
  & { origin?: string; giftBox?: boolean; cats?: string[] }; // for the shop filters

/** A banner picture on a category page, under the sub-category buttons. `mobile` = the phone version; `href` = where a click goes. */
export type Banner = { pic: string; mobile?: string; href?: string; alt?: string };

/** A sub-category. It can hold its own sub-categories, to any depth (Spirits → Whisky → Single Malt → …). */
export type Sub = { name: string; slug: string; cats: string[]; hidden?: boolean; subs?: Sub[]; pinned?: string[]; sizes?: string[]; banner?: Banner }; // pinned: product slugs shown first, in this order; sizes: the Size filter's choices, in order (none = automatic)
export type Section = {
  name: string; slug: string; blurb: string; cats: string[]; subs: Sub[]; deal?: boolean;
  hidden?: boolean; // left out of the menu, homepage and its page (set in Admin → Products → Categories)
  pic?: string; // picture link for the menu and "Shop by type" tile
  picProduct?: string; // or this product's photo (slug); blank both = first product in stock
  brands?: string[]; // brands in the menu's "Top brands" column, in this order; none = the 7 with most products
  third?: "sizes" | "prices" | "none"; // the menu's third column: popular sizes (default), price ranges, or nothing
  pinned?: string[]; // product slugs shown first on its page, in this order
  sizes?: string[]; // sizes offered in its Size filter, in this order; none = the 10 most common
  banner?: Banner; // picture on its page, under the sub-category buttons
};
