// The home page's "Latest results": the newest confirmed results across every public tournament (fictional data only).
import { describe, expect, it } from 'vitest';
import { latestResults, type CompetitionSite, type ResultView } from '../../src/lib/competition/public/model';
import { competitionSeedProvider } from '../../src/lib/competition/public/seed';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';

const result = (id: string, updatedAt: string): ResultView => ({
  id,
  dbId: id,
  video: null,
  matchNumber: 1,
  a: [],
  b: [],
  status: 'completed',
  winner: 'A',
  games: [],
  round: 'F',
  court: null,
  updatedAt,
});

const site = (events: Array<{ tournament: string; title: string; path: string; results: ResultView[] }>): Pick<CompetitionSite, 'tournaments'> =>
  ({
    tournaments: events.map((e, i) => ({
      id: `t${i}`,
      slug: `t${i}`,
      name: e.tournament,
      path: `/competitions/t${i}/`,
      startDate: null,
      endDate: null,
      city: null,
      venue: null,
      status: null,
      events: [{ title: e.title, path: e.path, results: e.results }],
    })),
  }) as unknown as Pick<CompetitionSite, 'tournaments'>;

describe('latestResults', () => {
  it('newest first across tournaments, with where each was played, cut to the limit', () => {
    const s = site([
      { tournament: 'Sample Open', title: "Men's singles", path: '/competitions/t0/ms/', results: [result('m1', '2026-11-07T10:00:00Z'), result('m2', '2026-11-07T12:00:00Z')] },
      { tournament: 'Demo League', title: "Women's doubles", path: '/competitions/t1/wd/', results: [result('m3', '2026-11-08T09:00:00Z')] },
    ]);
    const got = latestResults(s, 2);
    expect(got.map((x) => x.result.id)).toEqual(['m3', 'm2']);
    expect(got[0]).toMatchObject({ tournamentName: 'Demo League', eventTitle: "Women's doubles", eventPath: '/competitions/t1/wd/' });
  });

  it('a stable order on equal times, an unreadable time last, and nothing for no results or a zero limit', () => {
    const s = site([{ tournament: 'Sample Open', title: 'Mixed doubles', path: '/competitions/t0/xd/', results: [result('b', '2026-11-07T10:00:00Z'), result('a', '2026-11-07T10:00:00Z'), result('c', 'not a time')] }]);
    expect(latestResults(s).map((x) => x.result.id)).toEqual(['a', 'b', 'c']);
    expect(latestResults(s, 0)).toEqual([]);
    expect(latestResults(site([]))).toEqual([]);
  });

  it('on the fictional seed: only confirmed results, each carrying its time', async () => {
    const built = buildCompetitionSite(await competitionSeedProvider.load(), { source: 'seed' });
    const all = built.tournaments.flatMap((t) => t.events.flatMap((e) => e.results));
    const got = latestResults(built, 100);
    expect(got.length).toBe(all.length);
    for (const x of got) expect(Number.isFinite(Date.parse(x.result.updatedAt))).toBe(true);
  });
});
