// D-156: clubs in the public draw (api.public_competition_entry_clubs, 0036): beside named players only, and optional for the build.
import { describe, expect, it } from 'vitest';
import { bracketMatchSummary, playRoundRank, sideClub } from '../../src/components/competition/helpers';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { SEED_ENTRY_CLUBS, seedCompetitionData } from '../../src/lib/competition/public/seed';

const site = (clubs = SEED_ENTRY_CLUBS as readonly (typeof SEED_ENTRY_CLUBS)[number][]) => buildCompetitionSite({ ...seedCompetitionData(), entryClubs: clubs }, { source: 'seed' });

describe('sideClub', () => {
  it('joins different clubs, prints one club once, and hides the club beside a protected player', () => {
    const p = (club: string | null, isProtected: boolean | null = false) => ({ name: 'Demo Name', protected: isProtected, club });
    expect(sideClub([p('Demo Club')])).toBe('Demo Club');
    expect(sideClub([p('Demo Club'), p('demo club')])).toBe('Demo Club');
    expect(sideClub([p('Demo Club'), p('Other Club')])).toBe('Demo Club / Other Club');
    expect(sideClub([p('Demo Club'), p('Other Club', true)])).toBe('');
    expect(sideClub([p('Demo Club', null)])).toBe('');
    expect(sideClub([p(null)])).toBe('');
    expect(sideClub([p(null), p('Demo Club')])).toBe('');
    expect(sideClub(null)).toBe('');
  });
});

describe('clubs on the event pages', () => {
  it('shows a named player’s club in the bracket and the entry list', () => {
    const events = site().tournaments.flatMap((t) => t.events);
    const summaries = events.flatMap((e) => (e.bracket ?? []).flatMap((r) => r.matches.map(bracketMatchSummary))).join('\n');
    expect(summaries).toContain('(Demo Smash Academy)');
    expect(events.flatMap((e) => e.entries).some((e) => e.club === 'Demo Smash Academy / Sample Shuttle Club')).toBe(true);
  });
  it('never carries the club of a junior event, even when the row leaks one', () => {
    expect(JSON.stringify(site())).not.toContain('Trial Junior Club');
  });
  it('leaves out a club that holds contact details, keeps an ordinary one with a number', () => {
    const phone = ['98765', '43210'].join(' ');
    const swap = (club: string) => JSON.stringify(site(SEED_ENTRY_CLUBS.map((c) => ({ ...c, player1_club: c.player1_club && club, player2_club: c.player2_club && club }))));
    for (const bad of [`Demo Academy ${phone}`, 'Demo Academy demo@example.com', 'www.example.com']) expect(swap(bad)).not.toContain(bad);
    expect(swap('Demo Academy 1998')).toContain('Demo Academy 1998');
  });
  it('builds without clubs when the view is not there yet', () => {
    expect(JSON.stringify(site([]))).not.toContain('Demo Smash Academy');
  });
});

it('playRoundRank puts groups before the knockout rounds', () => {
  expect(['F', 'group', 'QF', 'SF'].sort((a, b) => playRoundRank(a) - playRoundRank(b))).toEqual(['group', 'QF', 'SF', 'F']);
});
