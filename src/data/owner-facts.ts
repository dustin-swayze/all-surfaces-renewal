/**
 * Facts only the owner can give, all in one place. Each stays null until the
 * owner has confirmed it; filling one in here is all it takes to put it on
 * the site. Write text facts the way the owner would say them ("we"), in a
 * sentence or two: they appear as a paragraph where the note was.
 *
 * While a fact is null:
 * - the dev server and Vercel preview builds show a dashed note where it would
 *   go ("[…, to confirm with the owner.]"), so the owner can see what's missing;
 * - production builds leave the note out, and leave out any question that
 *   can't be answered without its fact (the cost and warranty questions on
 *   Before you book). scripts/check-owner-notes.mjs fails a production build
 *   if a note gets through anyway.
 *
 * The question to ask the owner for each fact is in FACTS below.
 */

export interface OwnerFacts {
  /** How the appointment is confirmed before the day. */
  appointmentConfirm: string | null;
  /** Where prices start for a standard tub, a tile surround and a countertop. */
  startingPrices: string | null;
  /** The prep steps, in order, and the coating used. */
  prepSteps: string | null;
  /** Hours before the first shower or bath, and before a countertop can be used. */
  cureTime: string | null;
  /** How the room is aired out, whether people need to be out of the house, and how long the smell lasts. */
  fumes: string | null;
  /** How long the warranty runs, what it covers and doesn't, and where it's written down. */
  warranty: string | null;
  /** Anything the coating needs on top of the care list, and how soon after the job it can be cleaned. */
  careExtra: string | null;
  /**
   * true once the owner is happy for Before you book to show national average
   * costs (This Old House, March 2026) beside the other options, marked as not
   * their prices. false hides that column everywhere, previews included.
   */
  nationalCostsOk: boolean | null;
  /** For About: the owner's name, a few sentences in their own words, and an optional portrait in public/images. */
  owner: { name: string; words: string; photo?: string; photoAlt?: string } | null;
  /** Towns beyond Johnson City, Kingsport and Bristol that the owner covers. */
  moreTowns: string[] | null;
  /** A number that takes text messages, e.g. "(423) 555-0123". "Text a photo" links appear once it's set. */
  textNumber: string | null;
  /** The Google Business Profile reviews link. Reviews and Home link to it once it's set. */
  googleReviewsUrl: string | null;
}

export const OWNER_FACTS: OwnerFacts = {
  appointmentConfirm: null,
  startingPrices: null,
  prepSteps: null,
  cureTime: null,
  fumes: null,
  warranty: null,
  careExtra: null,
  nationalCostsOk: null,
  owner: null,
  moreTowns: null,
  textNumber: null,
  googleReviewsUrl: null,
};

export type FactKey = keyof OwnerFacts;
/** Facts that are a sentence or two of the owner's own words. */
export type TextFactKey = 'appointmentConfirm' | 'startingPrices' | 'prepSteps' | 'cureTime' | 'fumes' | 'warranty' | 'careExtra';

/**
 * For each fact: what the draft note says where it will go, and the one-line
 * question to ask the owner.
 */
export const FACTS: Record<FactKey, { note: string; ask: string }> = {
  appointmentConfirm: {
    note: 'How we confirm the appointment before the day',
    ask: 'How do you confirm an appointment before the day (a call, a text, the day before)?',
  },
  startingPrices: {
    note: 'Where prices start for a standard tub, a tile surround and a countertop',
    ask: 'Where do your prices start for a standard tub, a tile surround and a countertop?',
  },
  prepSteps: {
    note: 'Our prep steps, in order, and the coating we use',
    ask: 'What are your prep steps before the coating goes on, in order, and which coating do you use?',
  },
  cureTime: {
    note: 'Hours until the first shower or bath, and until a countertop can be used',
    ask: 'How many hours before someone can shower or bathe in a refinished tub, and before a countertop can be used?',
  },
  fumes: {
    note: 'How we air out the room, whether you need to be out of the house, and how long the smell lasts',
    ask: 'How do you air out the room, do people need to leave the house, and how long does the smell last?',
  },
  warranty: {
    note: "How long the warranty runs, what it covers, what it doesn't, and where it's written down",
    ask: "How long is your warranty, what does it cover and not cover, and is it written down for the customer?",
  },
  careExtra: {
    note: 'Anything our coating needs on top of this, and how soon after the job it can be cleaned',
    ask: 'Does your coating need any care beyond the five rules on the list, and how soon after the job can it be cleaned?',
  },
  nationalCostsOk: {
    note: 'Showing national average costs here, not our prices',
    ask: 'May the site show national average costs from This Old House beside the other options, marked as not your prices?',
  },
  owner: {
    note: "Owner's name and portrait, with two or three sentences in their own words",
    ask: "What name should the About page use, may we use a photo of you, and what would you tell a new customer in two or three sentences?",
  },
  moreTowns: {
    note: 'Towns beyond the Tri-Cities',
    ask: 'Which towns beyond Johnson City, Kingsport and Bristol do you cover?',
  },
  textNumber: {
    note: 'A number that takes text messages',
    ask: 'Which number can customers text a photo to?',
  },
  googleReviewsUrl: {
    note: 'Google review link',
    ask: "What's the link to your Google Business Profile reviews?",
  },
};

/** True in builds that show owner-fact notes (dev server, previews); false in production. */
export const DRAFT: boolean = typeof __OWNER_NOTES__ !== 'undefined' && __OWNER_NOTES__;

/** What Before you book can show in this build. Drafts show everything, with notes for what's missing. */
export const SHOWS = {
  /** "What will it cost?" says nothing useful without starting prices. */
  costQuestion: DRAFT || OWNER_FACTS.startingPrices !== null,
  /** "What does the warranty cover?" has no answer without the warranty. */
  warrantyQuestion: DRAFT || OWNER_FACTS.warranty !== null,
  /** The national costs column needs the owner's yes; a no hides it everywhere. */
  costColumn: OWNER_FACTS.nationalCostsOk === true || (DRAFT && OWNER_FACTS.nationalCostsOk === null),
};

/**
 * The topics a "before you book" link can promise in this build, so no link
 * names an answer the page leaves out. Capitalised, without a full stop.
 */
export function answersTopics(): string {
  const cost = SHOWS.costQuestion || SHOWS.costColumn;
  if (cost && SHOWS.warrantyQuestion) return 'Cost, cure time and warranty';
  if (cost) return 'Cost, cure time and peeling';
  if (SHOWS.warrantyQuestion) return 'Peeling, cure time and warranty';
  return 'Peeling, cure time and fumes';
}
