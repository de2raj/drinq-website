/** Customer account status, set by staff on the customer's page. */
export const ACCOUNT_STATUSES = {
  active: { label: "Active", note: "Can sign in and order as normal." },
  hold: { label: "On hold", note: "Can sign in and see their account, but can't place orders until you set them back to Active." },
  blacklisted: { label: "Blacklisted", note: "Can't sign in or order, also as a guest with the same email or mobile." },
  closed: { label: "Closed", note: "Account closed (for example at their request). Can't sign in or order." },
} as const;
export type AccountStatus = keyof typeof ACCOUNT_STATUSES;

export const isStatus = (s: unknown): s is AccountStatus => typeof s === "string" && s in ACCOUNT_STATUSES;
export const statusInfo = (s: string) => ACCOUNT_STATUSES[isStatus(s) ? s : "active"];
/** Can't order online. */
export const cantOrder = (s: string) => s !== "active" && isStatus(s);
/** Can't sign in at all. */
export const cantSignIn = (s: string) => s === "blacklisted" || s === "closed";
