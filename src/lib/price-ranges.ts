/** Price bands used by the category filters and the menu's "Shop by price" column (cents; from inclusive, to exclusive). */
export const PRICES: [string, number, number][] = [
  ["Under $30", 0, 3000], ["$30 – $60", 3000, 6000], ["$60 – $100", 6000, 10000], ["$100 – $200", 10000, 20000], ["$200 and up", 20000, 1e12],
];
