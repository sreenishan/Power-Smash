// "Demo Tamil Nadu State Open": one large made-up tournament in progress, built by the real engines for a given day (build.ts), as the
// rows of the public pages (public.ts), of the admin memory store (memory.ts) and of the development database (sql-spec.ts).
export { buildStateOpenDemo } from './build';
export type { DemoEntry, DemoEvent, DemoLiveMatch, DemoMatch, DemoMatchStatus, DemoSlot, StateOpenDemo } from './build';
export { STATE_OPEN, STATE_OPEN_ID_PREFIX } from './data';
export type { DemoPerson } from './data';
export { stateOpenPublicData } from './public';
export type { StateOpenPublicOptions } from './public';
export { stateOpenMemoryRows } from './memory';
export type { StateOpenMemoryRows } from './memory';
