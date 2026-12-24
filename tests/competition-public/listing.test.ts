// The tournament lists (home "Upcoming tournaments", /tournaments/) show the owner's list AND the tournaments approved in the admin.
// Fictional data only.
import { describe, expect, it } from 'vitest';
import type { TournamentRecord } from '../../src/content/tournaments';
import { splitTournaments } from '../../src/content/tournaments';
import { detailsLookup, extrasLookup, hrefLookup, listedTournaments } from '../../src/lib/competition/public/listing';
import { tournamentEntryText } from '../../src/lib/competition/public/overview';
import type { CompetitionSite, CompetitionTournamentPage } from '../../src/lib/competition/public/model';

const owner = (over: Partial<TournamentRecord> = {}): TournamentRecord => ({
  slug: 'sample-open-2026-chennai',
  name: 'Sample Open 2026',
  startDate: '2026-12-20',
  endDate: null,
  venue: 'Demo Hall',
  city: 'Chennai',
  district: 'Chennai',
  level: 'District',
  categories: [],
  organizerName: null,
  description: null,
  status: 'scheduled',
  coveredByPowerSmash: false,
  showContact: false,
  contact: null,
  ...over,
});

const comp = (over: Partial<CompetitionTournamentPage> = {}): CompetitionTournamentPage => ({
  id: 'c1',
  slug: 'demo-cup-2026',
  name: 'Demo Cup 2026',
  path: '/competitions/demo-cup-2026/',
  startDate: '2026-12-27',
  endDate: '2026-12-28',
  city: 'Mockpet',
  venue: 'Test Arena',
  status: 'published',
  events: [{ title: "Men's singles" }, { title: "Men's singles" }, { title: "Women's doubles" }] as unknown as CompetitionTournamentPage['events'],
  matchesPath: '/competitions/demo-cup-2026/matches/',
  phase: 'upcoming',
  figures: { events: 3, entries: 0, played: 0, toPlay: 0, courts: 0 },
  matches: [],
  ...over,
});

const site = (tournaments: CompetitionTournamentPage[], source: CompetitionSite['source'] = 'supabase') => ({ source, tournaments });

describe('listedTournaments', () => {
  it('adds an approved admin tournament, linking to its draws and results', () => {
    const list = listedTournaments([owner()], site([comp()]));
    expect(list.map((x) => x.href)).toEqual(['/tournaments/sample-open-2026-chennai/', '/competitions/demo-cup-2026/']);
    const t = list[1]!.tournament;
    expect(t).toMatchObject({ name: 'Demo Cup 2026', startDate: '2026-12-27', endDate: '2026-12-28', venue: 'Test Arena', city: 'Mockpet', status: 'scheduled', showContact: false, contact: null, coveredByPowerSmash: false });
    expect(t.categories).toEqual(["Men's singles", "Women's doubles"]);
  });

  it("carries the organizer's details to the card (D-157), and none for the owner's own list", () => {
    const details = { organization: 'Demo Club', categories: null, ageGroups: null, entryFee: '500', registrationDetails: null, registrationLink: 'https://example.com/r' };
    const list = listedTournaments([owner()], site([comp({ details })]));
    expect(list.map((x) => detailsLookup(list)(x.tournament))).toEqual([null, details]);
  });

  it('lists a tournament once when the owner also listed it (same address and first day)', () => {
    const list = listedTournaments([owner({ slug: 'demo-cup-2026', startDate: '2026-12-27' })], site([comp()]));
    expect(list).toHaveLength(1);
    expect(list[0]!.href).toBe('/tournaments/demo-cup-2026/');
  });

  it('D-159: a completed tournament says so, and district and level survive the first event', () => {
    const t = listedTournaments([], site([comp({ status: 'completed', district: 'Mock District', level: 'open' })]))[0]!.tournament;
    expect(t).toMatchObject({ status: 'completed', district: 'Mock District', level: 'Open' });
  });

  it('D-159: entries and draws reach the card, also when the owner listed the tournament too', () => {
    const events = [{ title: 'A', drawPublished: true, entryCount: 8 }, { title: 'B', drawPublished: false, entryCount: 5 }] as unknown as CompetitionTournamentPage['events'];
    const extras = (list: ReturnType<typeof listedTournaments>) => list.map((x) => extrasLookup(list)(x.tournament));
    const want = { entryText: '13 entries', drawsHref: '/competitions/demo-cup-2026/draws/', registrationDeadline: '2026-12-20' };
    expect(extras(listedTournaments([], site([comp({ events, registrationDeadline: '2026-12-20' })])))[0]).toMatchObject(want);
    expect(extras(listedTournaments([owner({ slug: 'demo-cup-2026', startDate: '2026-12-27' })], site([comp({ events, registrationDeadline: '2026-12-20' })])))[0]).toMatchObject(want);
    expect(extras(listedTournaments([owner()], site([])))).toEqual([null]);
    // an event with an unknown number is never left out of a total in silence
    expect(tournamentEntryText([{ drawPublished: true, entryCount: 8 }, { drawPublished: false, entryCount: null }])).toBe('8 entries in the published draws');
    expect(tournamentEntryText([{ drawPublished: false, entryCount: null }])).toBeNull();
  });

  it('never lists the fictional seed, a tournament without a first day, and keeps cancelled and postponed visible as such', () => {
    expect(listedTournaments([], site([comp()], 'seed'))).toEqual([]);
    expect(listedTournaments([], site([comp({ startDate: null })]))).toEqual([]);
    expect(listedTournaments([], site([comp({ status: 'cancelled' })]))[0]!.tournament.status).toBe('cancelled');
    expect(listedTournaments([], site([comp({ endDate: '2026-12-01' })]))[0]!.tournament.endDate).toBeNull();
  });

  it('flows through the shared split: upcoming by date, and each card keeps its link', () => {
    const list = listedTournaments([owner()], site([comp(), comp({ id: 'c2', slug: 'old-cup-2026', path: '/competitions/old-cup-2026/', startDate: '2026-11-01', endDate: null })]));
    const { upcoming, past } = splitTournaments(list.map((x) => x.tournament), '2026-12-17');
    expect(upcoming.map((t) => t.name)).toEqual(['Sample Open 2026', 'Demo Cup 2026']);
    expect(past.map((t) => t.name)).toEqual(['Demo Cup 2026']);
    const hrefOf = hrefLookup(list);
    expect(upcoming.map(hrefOf)).toEqual(['/tournaments/sample-open-2026-chennai/', '/competitions/demo-cup-2026/']);
    expect(hrefOf(past[0]!)).toBe('/competitions/old-cup-2026/');
  });
});
