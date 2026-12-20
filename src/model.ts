export const academies = [
  "Sligo",
  "Mayo",
  "Ballinasloe",
  "Letterkenny",
] as const;
export type Academy = (typeof academies)[number];
export type Listing = {
  id: string;
  name: string;
  academy: Academy;
  destinations: Academy[];
  note: string;
  cohort: string;
  avatar: number;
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
    cohort: "4th year",
    note: "Hoping to move closer to home in Castlebar.",
    avatar: 0,
  },
  {
    name: "Rohan Shah",
    academy: "Mayo",
    destinations: ["Letterkenny", "Sligo"],
    cohort: "4th year",
    note: "I have family in Donegal, so Letterkenny is my first choice.",
    avatar: 1,
  },
  {
    name: "Niamh Walsh",
    academy: "Ballinasloe",
    destinations: ["Sligo"],
    cohort: "5th year",
    note: "Hoping to share a place with my friends in Sligo.",
    avatar: 2,
  },
  {
    name: "Ella Okafor",
    academy: "Letterkenny",
    destinations: ["Ballinasloe"],
    cohort: "4th year",
    note: "I can commute from home if I get a spot in Ballinasloe.",
    avatar: 3,
  },
  {
    name: "Conor Ryan",
    academy: "Mayo",
    destinations: ["Ballinasloe", "Letterkenny"],
    cohort: "5th year",
    note: "Happy to swap for either academy for the next semester.",
    avatar: 4,
  },
  {
    name: "Mei Lin",
    academy: "Sligo",
    destinations: ["Letterkenny"],
    cohort: "4th year",
    note: "I already have accommodation in Letterkenny.",
    avatar: 5,
  },
].map((p, i) => ({ ...p, id: "sample-" + i, updated: 0 }) as Listing);
export const sample = (p: Listing) => p.id.startsWith("sample-");
