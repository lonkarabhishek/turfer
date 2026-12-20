/**
 * The words of "Ask for a slot" a player reads on TapTurf: the turf
 * page's button and the sheet (components/turf/SlotAskSheet.tsx). They ask
 * and promise nothing: the turf answers on WhatsApp. Never "book" or
 * "booking" (BANNED_COPY, lib/seo/defaults.ts; npm run test:slotask runs
 * every line through it). No imports.
 */
export const ASK_COPY = {
  /** The turf page's button, where WhatsApp used to be. */
  entry: "Ask for a slot",
  title: "Ask for a slot",
  lead: "Pick a time. WhatsApp opens with your message, ready to edit. The turf replies there.",
  day: "Day",
  time: "Start time",
  howLong: "How long",
  sport: "Sport",
  players: "Players",
  playersHint: "Optional",
  fewer: "Fewer players",
  more: "More players",
  noPlayers: "Not set",
  send: "Send on WhatsApp",
  pickTime: "Pick a start time",
  /** The plain chat, one tap away. */
  justMessage: "Just message them",
  close: "Close",
  free: "Free",
  /** Under the times, when the owner's marks are fresh. */
  freeLegend: "Free: marked by the owner. Other hours may be open too, so ask.",
  /** On a turf that takes requests on TapTurf for its free hours (the pilot, components/turf/RequestSheet.tsx). */
  freeRequest: "Free: marked by the owner. Tap one to send the turf a request on TapTurf. For other hours, ask on WhatsApp.",
  /** The hours of a day whose hours we don't know. */
  guessed: "We don't have this turf's hours for this day, so these are the usual ones.",
  closed: (weekday: string) => `Closed on ${weekday}s. Pick another day.`,
  noneLeft: "No hours left today. Pick another day.",
  afterMidnight: "After midnight",
  /** Under the button, signed out: Send is behind the page's own sign-in. */
  signIn: "Quick sign-in first. Your choice is kept.",
  /** In the lead's place, back from that sign-in. */
  back: "You're signed in. Send your message.",
  hours: (minutes: number) => (minutes === 60 ? "1 h" : minutes === 90 ? "1.5 h" : `${minutes / 60} h`),
  /**
   * Shown first, every time the sheet opens from the button (the site owner, 20 Dec 2026: "Ask for a Slot option make
   * it very clear when user taps that this is just enquiry and not availability of turfs. Give a good popup before they
   * see"). Not shown again on the way back from the sign-in, where the player already saw it.
   */
  noticeTitle: "Just a question to the turf",
  noticeWhat: "This sends the turf a WhatsApp message asking if your time is free.",
  noticeNot: "It does not hold the slot or confirm it. The times you pick from are just times to ask about. They don't mean the turf is free then.",
  noticeYes: "The slot is yours only when the turf replies yes.",
  noticeOk: "OK, ask the turf",
  noticeCancel: "Cancel",
} as const;
