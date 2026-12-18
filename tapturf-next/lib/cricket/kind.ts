// What kind of cricket a match or a tournament is (the site owner, 16 Dec 2026: "while scoring, ask what scoring is
// this for. Is it open ground, turf (box cricket), gully cricket. Once thats selected, ask if its Tennis ball or Cork
// ball for open ground. And underarm, overarm or proper bowling for Box cricket or gully cricket. Ask this for
// Tournaments too ... Then once players are scored show that difference").
//
// One short value travels everywhere (a match's setup, a tournament's settings, a player's stat line): the ground,
// then, when it was answered, the ball (open ground) or the bowling (box and gully). "box" alone means the second
// question was skipped. Pure, relative imports only: the app keeps a copy (src/shared/cricket/kind.ts).

export type Ground = "open" | "box" | "gully";
export type MatchKind =
  | "open"
  | "open-tennis"
  | "open-cork"
  | "box"
  | "box-underarm"
  | "box-overarm"
  | "box-proper"
  | "gully"
  | "gully-underarm"
  | "gully-overarm"
  | "gully-proper";

export const GROUNDS: { value: Ground; label: string; hint: string }[] = [
  { value: "open", label: "Open ground", hint: "A full-size ground" },
  { value: "box", label: "Turf (box cricket)", hint: "A netted turf" },
  { value: "gully", label: "Gully cricket", hint: "Street, society or a park" },
];

/** The second question, by ground. */
export const SECOND: Record<
  Ground,
  { title: string; options: { value: string; label: string }[] }
> = {
  open: {
    title: "Which ball?",
    options: [
      { value: "tennis", label: "Tennis ball" },
      { value: "cork", label: "Cork ball" },
    ],
  },
  box: {
    title: "How is the bowling?",
    options: [
      { value: "underarm", label: "Underarm" },
      { value: "overarm", label: "Overarm" },
      { value: "proper", label: "Proper bowling" },
    ],
  },
  gully: {
    title: "How is the bowling?",
    options: [
      { value: "underarm", label: "Underarm" },
      { value: "overarm", label: "Overarm" },
      { value: "proper", label: "Proper bowling" },
    ],
  },
};

export const MATCH_KINDS: readonly MatchKind[] = [
  "open",
  "open-tennis",
  "open-cork",
  "box",
  "box-underarm",
  "box-overarm",
  "box-proper",
  "gully",
  "gully-underarm",
  "gully-overarm",
  "gully-proper",
];

export function readKind(x: unknown): MatchKind | null {
  return typeof x === "string" && (MATCH_KINDS as readonly string[]).includes(x)
    ? (x as MatchKind)
    : null;
}

export function kindOf(ground: Ground, second: string | null): MatchKind {
  const k = second ? `${ground}-${second}` : ground;
  return readKind(k) ?? ground;
}

export function groundOf(k: MatchKind): Ground {
  return k.split("-")[0] as Ground;
}

export function secondOf(k: MatchKind): string | null {
  return k.includes("-") ? k.split("-")[1] : null;
}

/** "Turf (box cricket) · Overarm", "Open ground · Tennis ball", "Gully cricket". */
export function kindLabel(k: MatchKind): string {
  const g = groundOf(k);
  const ground = GROUNDS.find((x) => x.value === g)?.label ?? "";
  const s = secondOf(k);
  const second = s ? SECOND[g].options.find((o) => o.value === s)?.label : null;
  return second ? `${ground} · ${second}` : ground;
}

/** The words a stats breakdown uses for a line with no type: matches scored before the question, or skipped. */
export const KIND_NOT_SET = "Type not set";
