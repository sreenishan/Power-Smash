// The cast of the made-up "Demo Tamil Nadu State Open": people, clubs, events and the plan of its four days. FICTIONAL: every person and
// club is invented and starts with "Demo"; the districts are real place names, nothing else is. No phone number, no email, no address.
// PURE data: no clock, no randomness. build.ts turns it into a tournament by running the real engines.
import { RULESET_PRESETS } from '../scoring/presets';
import type { Ruleset } from '../scoring';
import type { Category, RoundCode } from '../types';

/** Reserved ids of this demo. NOT the prefix of supabase/demo/competition-demo.sql (…-8000-…), so neither removal script sees the other's rows. */
export const STATE_OPEN_ID_PREFIX = 'de000000-0000-4000-8001-';
export const demoId = (n: number): string => STATE_OPEN_ID_PREFIX + String(n).padStart(12, '0');

export const STATE_OPEN = {
  id: demoId(1),
  slug: 'demo-tamil-nadu-state-open',
  name: 'Demo Tamil Nadu State Open',
  level: 'state',
  city: 'Demopuram',
  district: 'Tiruchirappalli',
  venue: 'Demo State Indoor Stadium',
  /** The first day, counted from the day the demo is made for; it ends the day after that day. */
  startOffset: -2,
  days: 4,
  courts: ['Court 1', 'Court 2', 'Court 3', 'Court 4'],
  /** Last day to register, counted from the first day. */
  deadlineOffset: -7,
  /** The draws were published this many days before the first day, at 6 pm. */
  publishedOffset: -3,
  rulesText: [
    'These are sample rules for a made-up tournament.',
    'Report to the desk 30 minutes before your match.',
    'A player who is not on court 10 minutes after the call loses by walkover.',
    'Feather shuttles are used in every event.',
    'Players get at least 30 minutes of rest between two matches.',
    'Under 19 players bring proof of age to the desk.',
    'The decision of the referee is final.',
  ].join('\n'),
  organization: 'Demo Shuttle Association',
  entryFeeText: 'Rs 500 singles, Rs 800 a pair',
} as const;

export type DemoAgeStatus = 'adult_confirmed' | 'unknown' | 'minor_suspected';

export interface DemoPerson {
  id: string;
  /** Short key used by the events below: m1, f1, j1. */
  key: string;
  name: string;
  ageStatus: DemoAgeStatus;
  /** An adult may still be hidden (he asked for it): protected on every public page. */
  visibility: 'public' | 'hidden';
  /** As typed on the entry form. For a protected person both must stay out of every public page. */
  club: string;
  district: string;
}

const CLUBS = ['Demo Falcon Club', 'Demo Lotus Academy', 'Demo Hilltop Shuttlers', 'Demo Harbour Club', 'Demo Banyan Academy', 'Demo Sunrise Shuttlers', 'Demo Granite Club'];
const DISTRICTS = ['Chennai', 'Coimbatore', 'Madurai', 'Salem', 'Erode', 'Vellore', 'Thanjavur', 'Tirunelveli', 'Kancheepuram'];
/** Only protected people have these two, so a leak can be found by looking for the words. */
export const PROTECTED_CLUB = 'Demo Quiet Corner Club';
export const PROTECTED_DISTRICT = 'The Nilgiris';

const MEN =
  'Arun W,Bala T,Charan V,Dinesh Q,Elango M,Farid N,Gokul W,Harish Y,Ilango P,Jagan D,Karthi Z,Lokesh U,Madhan J,Naveen X,Omkar L,Prabhu F,Ramesh Q,Saravanan W,Tamizh O,Udhay C,Vasanth Z,Yuvan E,Anbu G,Bharath U,Cheran I,Deva Y,Ezhil O,Ganesh X,Hari Z,Inba F,Jeeva Q,Kumaran E,Logesh Y,Mugil A,Nandha W,Pari U,Rishi Z,Senthil X,Thiru I,Vetri O,Yogesh Q,Raghav Z,Zubin H'.split(',');
const WOMEN = 'Anitha Z,Bhavani Y,Chitra Q,Devi X,Eswari U,Gayathri O,Hema W,Indu Z,Janani Q,Kavitha Y,Lalitha X,Malar U'.split(',');
const JUNIORS = 'Aadhi Z,Kavin Q,Nithin X,Pranav W,Rohan Y,Sanjay U,Tarun O,Varun Z'.split(',');

/** The adult who asked not to be shown (men's singles) and the player whose age nobody confirmed (men's doubles). */
export const HIDDEN_ADULT_KEY = 'm17';
export const UNKNOWN_AGE_KEY = 'm43';

function person(key: string, first: number, i: number, short: string): DemoPerson {
  const junior = key.startsWith('j');
  const ageStatus: DemoAgeStatus = junior ? (i % 2 === 0 ? 'minor_suspected' : 'unknown') : key === UNKNOWN_AGE_KEY ? 'unknown' : 'adult_confirmed';
  const shown = ageStatus === 'adult_confirmed' && key !== HIDDEN_ADULT_KEY;
  return {
    id: demoId(first + i + 1),
    key,
    name: `Demo ${short}`,
    ageStatus,
    visibility: shown ? 'public' : 'hidden',
    club: shown ? CLUBS[(i * 3) % CLUBS.length]! : PROTECTED_CLUB,
    district: shown ? DISTRICTS[(i * 2) % DISTRICTS.length]! : PROTECTED_DISTRICT,
  };
}

export const DEMO_PEOPLE: readonly DemoPerson[] = [
  ...MEN.map((n, i) => person(`m${i + 1}`, 1000, i, n)),
  ...WOMEN.map((n, i) => person(`f${i + 1}`, 1100, i, n)),
  ...JUNIORS.map((n, i) => person(`j${i + 1}`, 1200, i, n)),
];

const preset = (key: string): Ruleset => ({ ...RULESET_PRESETS.find((p) => p.key === key)!.ruleset });

export interface DemoEventPlan {
  key: 'ms' | 'md' | 'xd' | 'ws' | 'bs';
  no: number;
  category: Category;
  ageGroup: string | null;
  format: 'knockout' | 'round_robin' | 'groups_knockout';
  ruleset: Ruleset;
  capacity: number;
  entryFeePaise: number;
  drawSeed: number;
  seeds: number;
  groups?: { count: number; advance: number };
  /** Entries by strength, best first: the first `seeds` are the seeds, and the stronger entry wins unless `upsets` says otherwise. */
  entries: readonly (readonly string[])[];
  /** Rounds that are over; `live` is the match numbers being played now. Everything else is still to come. */
  played: readonly RoundCode[];
  live: readonly number[];
  /** Match numbers the weaker entry wins, is given a walkover in favour of the stronger one, or ends with the weaker one retiring. */
  upsets: readonly number[];
  walkovers: readonly number[];
  retirements: readonly number[];
}

export const DEMO_EVENTS: readonly DemoEventPlan[] = [
  {
    // 28 players on 32 lines: four byes. The quarter-finals are on now: two live, two next up; the semi-finals and the final are unplayed.
    key: 'ms', no: 1, category: 'MS', ageGroup: null, format: 'knockout', ruleset: preset('standard'), capacity: 32, entryFeePaise: 50000, drawSeed: 20270, seeds: 8,
    entries: Array.from({ length: 28 }, (_, i) => [`m${i + 1}`]),
    played: ['R32', 'R16'], live: [25, 26], upsets: [6, 19], walkovers: [3], retirements: [],
  },
  {
    // Four groups of three, two of each go through and cross over (A1 v B2 ...). Quarter-finals played, semi-finals this afternoon.
    key: 'md', no: 2, category: 'MD', ageGroup: null, format: 'groups_knockout', ruleset: preset('standard'), capacity: 12, entryFeePaise: 80000, drawSeed: 20271, seeds: 4,
    groups: { count: 4, advance: 2 },
    entries: [['m29', 'm30'], ['m31', 'm32'], ['m5', 'm33'], ['m34', 'm35'], ['m9', 'm36'], ['m37', 'm38'], ['m11', 'm12'], ['m39', 'm40'], ['m13', 'm41'], ['m14', 'm20'], ['m42', 'm22'], ['m23', UNKNOWN_AGE_KEY]],
    played: ['group', 'QF'], live: [], upsets: [15], walkovers: [], retirements: [],
  },
  {
    // Finished: 12 pairs on 16 lines, best of 3 to 15.
    key: 'xd', no: 3, category: 'XD', ageGroup: null, format: 'knockout', ruleset: preset('best3to15'), capacity: 16, entryFeePaise: 80000, drawSeed: 20272, seeds: 4,
    entries: Array.from({ length: 12 }, (_, i) => [`m${i + 29}`, `f${i + 1}`]),
    played: ['R16', 'QF', 'SF', 'F'], live: [], upsets: [14], walkovers: [], retirements: [11],
  },
  {
    // Finished: everyone plays everyone, one game to 30.
    key: 'ws', no: 4, category: 'WS', ageGroup: null, format: 'round_robin', ruleset: preset('one30'), capacity: 6, entryFeePaise: 50000, drawSeed: 20273, seeds: 2,
    entries: [['f1'], ['f3'], ['f2'], ['f5'], ['f8']],
    played: ['league'], live: [], upsets: [], walkovers: [], retirements: [],
  },
  {
    // Not started, and a junior event: nobody is named anywhere.
    key: 'bs', no: 5, category: 'BS', ageGroup: 'U19', format: 'knockout', ruleset: preset('standard'), capacity: 8, entryFeePaise: 50000, drawSeed: 20274, seeds: 2,
    entries: Array.from({ length: 8 }, (_, i) => [`j${i + 1}`]),
    played: [], live: [], upsets: [], walkovers: [], retirements: [],
  },
];

/** The two strongest women play this one: 30-29, the closest game there is. */
export const CLOSE_GAME = { event: 'ws', pair: [1, 2], a: 30, b: 29 } as const;

/** The two matches being played: every rally until now. `lost` games go to side B. */
export const LIVE_SCORES: Readonly<Record<number, { firstServer: 'A' | 'B'; games: readonly (readonly [number, number])[] }>> = {
  25: { firstServer: 'A', games: [[21, 17], [11, 9]] },
  26: { firstServer: 'B', games: [[19, 21], [8, 6]] },
};
/** Minutes of play in the live matches at the moment the demo shows. */
export const LIVE_MINUTES = 30;

export interface DemoSession {
  event: DemoEventPlan['key'];
  rounds: readonly RoundCode[];
  /** 0 = the first day. */
  day: number;
  from: string;
  minutes: number;
  /** Courts in turn; absent = the first free one. */
  courts?: readonly string[];
}

export const REST_MINUTES = 30;
export const PLAY_HOURS = { start: '09:00', end: '20:00' } as const;

/** The plan of play; the scheduler finds the court and the exact time, in this order. */
export const DEMO_SESSIONS: readonly DemoSession[] = [
  { event: 'ms', rounds: ['R32'], day: 0, from: '09:00', minutes: 45 },
  { event: 'xd', rounds: ['R16'], day: 0, from: '11:00', minutes: 35 },
  { event: 'ws', rounds: ['league'], day: 0, from: '13:00', minutes: 25 },
  { event: 'ms', rounds: ['R16'], day: 1, from: '09:00', minutes: 45 },
  { event: 'md', rounds: ['group'], day: 1, from: '10:00', minutes: 45 },
  { event: 'xd', rounds: ['QF', 'SF', 'F'], day: 1, from: '15:00', minutes: 35 },
  { event: 'md', rounds: ['QF'], day: 2, from: '09:00', minutes: 45 },
  { event: 'ms', rounds: ['QF'], day: 2, from: '10:30', minutes: 45, courts: ['Court 1', 'Court 2'] },
  { event: 'bs', rounds: ['QF', 'SF'], day: 2, from: '13:00', minutes: 45 },
  { event: 'md', rounds: ['SF'], day: 2, from: '16:00', minutes: 45, courts: ['Court 1', 'Court 2'] },
  { event: 'ms', rounds: ['SF'], day: 3, from: '09:30', minutes: 45, courts: ['Court 1', 'Court 2'] },
  { event: 'bs', rounds: ['F'], day: 3, from: '11:00', minutes: 45, courts: ['Court 1'] },
  { event: 'md', rounds: ['F'], day: 3, from: '14:00', minutes: 45, courts: ['Court 1'] },
  { event: 'ms', rounds: ['F'], day: 3, from: '16:00', minutes: 45, courts: ['Court 1'] },
];
