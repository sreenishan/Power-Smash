// The tournament ticket (D-157): what a first-time visitor is told, and what is never made up. Fictional data only.
import { describe, expect, it } from 'vitest';
import type { TournamentRecord } from '../../src/content/tournaments';
import { emptyListingDetails, type ListingDetails } from '../../src/lib/contracts/listing-details';
import { dateBadge } from '../../src/lib/dates';
import { tournamentTicket } from '../../src/lib/tournament-ticket';

const rec = (over: Partial<TournamentRecord> = {}): TournamentRecord => ({
  slug: 'sample-open-2026', name: 'Sample Open', startDate: '2026-12-27', endDate: null, venue: 'Demo Hall', city: 'Mockpet', district: 'Mockpet', level: null, categories: [],
  organizerName: null, description: null, status: 'scheduled', coveredByPowerSmash: false, showContact: false, contact: null, ...over,
});
const det = (over: Partial<ListingDetails> = {}): ListingDetails => ({ ...emptyListingDetails(), ...over });
const LINK = 'https://example.com/register';

describe('dateBadge', () => {
  it('one day, a few days, over a month end and over a year end', () => {
    expect(dateBadge('2026-12-27')).toEqual({ weekday: 'Sun', days: '27', month: 'Dec 2026', until: null });
    expect(dateBadge('2026-12-27', '2026-12-27').weekday).toBe('Sun');
    expect(dateBadge('2026-12-26', '2026-12-27')).toEqual({ weekday: 'Sat – Sun', days: '26–27', month: 'Dec 2026', until: null });
    expect(dateBadge('2026-10-30', '2026-11-02')).toEqual({ weekday: 'Fri – Mon', days: '30', month: 'Oct', until: 'to 2 Nov 2026' });
    expect(dateBadge('2026-12-31', '2027-01-01')).toMatchObject({ month: 'Dec 2026', until: 'to 1 Jan 2027' });
  });
});

describe('tournamentTicket', () => {
  it('counts down in plain words', () => {
    const c = (today: string, over: Partial<TournamentRecord> = {}) => tournamentTicket(rec(over), null, today).countdown;
    expect(c('2026-12-23')).toBe('In 4 days');
    expect(c('2026-12-26')).toBe('Tomorrow');
    expect(c('2026-12-27')).toBe('Happening now');
    expect(c('2026-12-28', { endDate: '2026-12-28' })).toBe('Happening now');
    expect(c('2026-12-28')).toBeNull();
    expect(c('2026-11-01')).toBeNull();
    expect(c('2026-12-23', { status: 'postponed' })).toBeNull();
  });
  it('shows what the organizer gave, and repeats no place name', () => {
    const k = tournamentTicket(rec(), det({ organization: 'Demo Club', categories: "Men's singles, Mixed doubles; men's singles", ageGroups: 'U13, U15', entryFee: '₹500 a player', registrationLink: LINK, registrationDetails: 'Fill the form' }), '2026-12-23');
    expect(k).toMatchObject({ place: 'Demo Hall, Mockpet', placeMissing: false, organizer: 'Demo Club', categories: ["Men's singles", 'Mixed doubles'], ageGroups: 'U13, U15', entryFee: '₹500 a player', registerUrl: LINK, detailsLabel: 'See how to enter' });
  });
  it('makes nothing up: a bare record says only that the place is missing, and only while it matters', () => {
    const bare = rec({ venue: null, city: ' ', district: null });
    expect(tournamentTicket(bare, null, '2026-12-23')).toMatchObject({ place: null, placeMissing: true, categories: [], entryFee: null, organizer: null, registerUrl: null, detailsLabel: 'See details' });
    expect(tournamentTicket(bare, null, '2026-12-28').placeMissing).toBe(false);
  });
  it('Register only before the first day, never when cancelled or postponed', () => {
    const d = det({ registrationLink: LINK });
    const url = (today: string, over: Partial<TournamentRecord> = {}) => tournamentTicket(rec(over), d, today).registerUrl;
    expect(url('2026-12-26')).toBe(LINK);
    expect(url('2026-12-27')).toBeNull();
    expect(url('2026-12-28')).toBeNull();
    expect(url('2026-12-23', { status: 'cancelled' })).toBeNull();
    expect(url('2026-12-23', { status: 'postponed' })).toBeNull();
  });
  it("the owner's own record gives its link only when the organizer agreed", () => {
    const contact = { name: null, registrationUrl: LINK };
    expect(tournamentTicket(rec({ contact }), null, '2026-12-23').registerUrl).toBeNull();
    expect(tournamentTicket(rec({ contact, showContact: true }), null, '2026-12-23').registerUrl).toBe(LINK);
  });
  it('D-159: entries, draws and the last day to register; Live scores only on the days themselves', () => {
    const extras = { entryText: '24 entries', drawsHref: '/competitions/sample-open-2026/draws/', liveHref: '/competitions/sample-open-2026/live/', registrationDeadline: '2026-12-24' };
    const k = (today: string, over: Partial<TournamentRecord> = {}) => tournamentTicket(rec(over), det({ registrationLink: LINK }), today, extras);
    expect(k('2026-12-24')).toMatchObject({ entryText: '24 entries', drawsHref: extras.drawsHref, liveHref: null, registerUrl: LINK, registerBy: 'Register by 24 December 2026' });
    // the day after the last day: no Register, no "Register by"
    expect(k('2026-12-25')).toMatchObject({ registerUrl: null, registerBy: null });
    expect(k('2026-12-27').liveHref).toBe(extras.liveHref);
    for (const status of ['cancelled', 'postponed', 'completed'] as const) expect(k('2026-12-27', { status })).toMatchObject({ liveHref: null, registerUrl: null });
    expect(tournamentTicket(rec(), null, '2026-12-23')).toMatchObject({ entryText: null, drawsHref: null, liveHref: null, registerBy: null });
  });
  it('the owner categories win, and a long list is cut with a count', () => {
    const k = tournamentTicket(rec({ categories: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] }), det({ categories: 'x' }), '2026-12-23');
    expect([k.categories.length, k.moreCategories]).toEqual([6, 2]);
  });
});
