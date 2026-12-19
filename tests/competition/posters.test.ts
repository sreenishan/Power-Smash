// D-139: approved organizer posters reach the public tournament lists and pages, only from the project's public bucket.
import { describe, expect, it } from 'vitest';


describe('approved posters on the public pages (D-139)', () => {
  it('gives an approved tournament its public poster address, only for one of our file names on the real project', async () => {
    const { buildCompetitionSite } = await import('../../src/lib/competition/public/model');
    const { emptyCompetitionData } = await import('../../src/lib/competition/public/provider');
    const { listedTournaments, posterLookup } = await import('../../src/lib/competition/public/listing');
    const name = `${'0a'.repeat(16)}.jpg`;
    const raw = {
      ...emptyCompetitionData(),
      listOnly: [
        { id: 'a', slug: 'fake-poster-cup-2026', name: 'Fake Poster Cup', start_date: '2026-12-27', end_date: null, city: 'Fake Town', venue: null, status: 'published', district: null, match_count: 0, poster_path: name },
        { id: 'b', slug: 'fake-bad-poster-2026', name: 'Fake Bad Poster', start_date: '2026-12-28', end_date: null, city: null, venue: null, status: 'published', district: null, match_count: 0, poster_path: '../creatives/x.jpg' },
      ],
    };
    const site = buildCompetitionSite(raw, { source: 'supabase', supabaseUrl: 'https://fakeref.supabase.co' });
    expect(site.listOnly.map((t) => t.posterUrl)).toEqual([`https://fakeref.supabase.co/storage/v1/object/public/tournament-posters/${name}`, null]);
    const listed = listedTournaments([], site);
    const posterOf = posterLookup(listed);
    expect(posterOf(listed[0]!.tournament)).toContain('/tournament-posters/');
    // without the project address (the seed, or a build without Supabase) there is no poster
    expect(buildCompetitionSite(raw, { source: 'supabase' }).listOnly[0]!.posterUrl).toBeNull();
  });
});
