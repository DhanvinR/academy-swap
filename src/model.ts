export const academies = [
  "Sligo",
  "Mayo",
  "Ballinasloe",
  "Letterkenny",
] as const;
export type Academy = (typeof academies)[number];
export const methods = [
  "In-app chat",
  "WhatsApp",
  "Email",
  "Instagram",
] as const;
export type ContactMethod = (typeof methods)[number];
export type Listing = {
  id: string;
  name: string;
  academy: Academy;
  destinations: Academy[];
  contactMethod: ContactMethod;
  contact?: string;
  updated: number;
};
export type Offer = {
  id: string;
  incoming: boolean;
  other: Listing;
  status: "pending" | "accepted" | "declined" | "closed";
  updated: number;
};
export type Message = {
  id: number;
  mine: boolean;
  body: string;
  created: number;
};
export type Board = {
  username?: string;
  me: Listing | null;
  listings: Listing[];
  saved: string[];
  offers: Offer[];
};
export const empty: Board = { me: null, listings: [], saved: [], offers: [] };
export function fits(a: Listing | null, b: Listing) {
  return (
    !!a &&
    a.destinations.includes(b.academy) &&
    b.destinations.includes(a.academy)
  );
}
export const examples: Listing[] = [
  {
    name: "Aoife Murphy",
    academy: "Sligo",
    destinations: ["Mayo"],
    contactMethod: "WhatsApp",
  },
  {
    name: "Rohan Shah",
    academy: "Mayo",
    destinations: ["Letterkenny", "Sligo"],
    contactMethod: "In-app chat",
  },
  {
    name: "Niamh Walsh",
    academy: "Ballinasloe",
    destinations: ["Sligo"],
    contactMethod: "Email",
  },
  {
    name: "Ella Okafor",
    academy: "Letterkenny",
    destinations: ["Ballinasloe"],
    contactMethod: "Instagram",
  },
  {
    name: "Conor Ryan",
    academy: "Mayo",
    destinations: ["Ballinasloe", "Letterkenny"],
    contactMethod: "In-app chat",
  },
  {
    name: "Mei Lin",
    academy: "Sligo",
    destinations: ["Letterkenny"],
    contactMethod: "WhatsApp",
  },
].map((p, i) => ({ ...p, id: "sample-" + i, updated: 0 }) as Listing);
export const sample = (p: Listing) => p.id.startsWith("sample-");
