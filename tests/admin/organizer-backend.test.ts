// The organizer backend of 0037: match videos, the paid mark, the player pages switch, the knockout that makes itself, planning that
// leaves timed matches alone, the clash report, the scoring rules lock and the tournament's own rules. Memory store, the scoped store
// and the Supabase backend (mock fetch). Fictional names only.
import { describe, expect, it, vi } from 'vitest';
import { createScopedCompetitionStore } from '../../src/lib/admin/accounts/scoped-store';
import { scheduleConflicts, type ConflictInput } from '../../src/lib/admin/competition/conflicts';
import { eventFeeders, planDraw } from '../../src/lib/admin/competition/draw';
import { MATCH_VIDEO_MESSAGES, parseMatchVideo, startSecondsFrom } from '../../src/lib/admin/competition/match-video';
import { COMP_SEED } from '../../src/lib/admin/competition/memory-backend';
import { ABANDONED_NOT_CONFIRMED, KNOCKOUT_NEEDS_NUMBER, NOTHING_TO_PLACE } from '../../src/lib/admin/competition/service';
import type { CompEntryRow, CompEventRow, CompMatchRow, CompPlayerRef, ConfirmResultResult } from '../../src/lib/admin/competition/types';
import { MemoryAdminStore, PREVIEW_STAFF, SEED, previewAs } from '../../src/lib/admin/memory-store';
import { DATABASE_UPDATE_NEEDED, createSupabaseAdminStore } from '../../src/lib/admin/supabase-store';
import type { StoreResult } from '../../src/lib/admin/types';
import { DEFAULT_RULESET } from '../../src/lib/competition/scoring';
import { registrationDeadlinePassed, rulesTextProblem, validateTournamentRules } from '../../src/lib/contracts/tournament-rules';

const NOW = new Date('2026-10-22T10:00:00.000Z');
const OWNER = { userId: '9a000000-0000-4000-8000-000000000001', role: 'owner' as const };
const R = 'demo reason';
const VID = 'demoVid_0-1';
const RULES = { ...DEFAULT_RULESET };
const GAME = [{ a: 21, b: 10 }, { a: 21, b: 12 }];

function store() {
  let n = 0;
  return new MemoryAdminStore({ now: () => NOW, newId: () => `90000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, randomSeed: () => 12345 });
}
function ok<T>(r: StoreResult<T>): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.errors ?? {})}`);
  return r.data;
}
const detail = async (s: MemoryAdminStore, eventId: string) => ok(await s.competitionEvent({ eventId }, OWNER));
async function publishMs(s: MemoryAdminStore) {
  const d = ok(await s.competitionGenerateDraw(OWNER, { eventId: COMP_SEED.eventMs, seed: 42, separateClubs: false, seeds: 0, reason: R }));
  ok(await s.competitionPublishDraw(OWNER, { eventId: COMP_SEED.eventMs, drawId: d.drawId, reason: R }));
}
const winA = { status: 'completed' as const, games: GAME, walkoverWinner: null, retiringSide: null };
async function record(s: MemoryAdminStore, eventId: string, matchId: string, result: Parameters<MemoryAdminStore['competitionRecordResult']>[1] | object) {
  const m = (await detail(s, eventId)).matches.find((x) => x.id === matchId)!;
  return ok(await s.competitionRecordResult(OWNER, { matchId, expectedRevision: m.revision, reason: R, ...winA, ...result }));
}
async function play(s: MemoryAdminStore, eventId: string, matchId: string, result: object = {}): Promise<ConfirmResultResult> {
  const rec = await record(s, eventId, matchId, result);
  return ok(await s.competitionConfirmResult(OWNER, { matchId, expectedRevision: rec.revision, reason: R }));
}
/** A published groups + knockout event with 2 groups of 3 (fictional players), and its group matches in order. */
async function groupsEvent(s: MemoryAdminStore, advancePerGroup = 2) {
  const { id: eventId } = ok(await s.competitionSaveEvent(OWNER, { id: null, tournamentId: SEED.t1, category: 'MS', ageGroup: '35+', format: 'groups_knockout', ruleset: RULES, capacity: 16, status: 'open', reason: R }));
  for (const n of ['Asha', 'Bala', 'Chitra', 'Deepa', 'Ezhil', 'Farid']) {
    const p = ok(await s.competitionCreatePlayer(OWNER, { tournamentId: SEED.t1, name: `Demo Group ${n}`, reason: R }));
    ok(await s.competitionAddEntry(OWNER, { eventId, players: [p.id], seed: null, status: 'confirmed', reason: R }));
  }
  const d = ok(await s.competitionGenerateDraw(OWNER, { eventId, seed: 9, separateClubs: false, seeds: 0, groupCount: 2, advancePerGroup, reason: R }));
  return { eventId, drawId: d.drawId };
}
/** Plays every group match (lower draw place wins); the results of `last` for the last one. Returns the last confirm. */
async function finishGroups(s: MemoryAdminStore, eventId: string, drawId: string) {
  ok(await s.competitionPublishDraw(OWNER, { eventId, drawId, reason: R }));
  const d = await detail(s, eventId);
  const place = new Map(d.draw!.slots.map((x) => [x.entryId, x.position]));
  const group = d.matches.filter((m) => m.roundCode === 'group');
  const result = (m: (typeof group)[number]) => (place.get(m.sideA)! < place.get(m.sideB)! ? {} : { games: GAME.map((g) => ({ a: g.b, b: g.a })) });
  return { group, result };
}

describe('the YouTube link of a match (D-160)', () => {
  it('reads the id and a start time, and refuses anything else in plain words', () => {
    const at = (url: string | null) => parseMatchVideo(url);
    expect(at(null)).toEqual({ ok: true, video: null });
    expect(at('  ')).toEqual({ ok: true, video: null });
    expect(at(VID)).toEqual({ ok: true, video: { videoId: VID, startSeconds: null } });
    expect(at(`https://youtu.be/${VID}?si=abc&t=90`)).toEqual({ ok: true, video: { videoId: VID, startSeconds: 90 } });
    expect(at(`youtube.com/watch?v=${VID}&t=1h2m3s`)).toEqual({ ok: true, video: { videoId: VID, startSeconds: 3723 } });
    expect(at(`https://www.youtube.com/live/${VID}?start=45`)).toEqual({ ok: true, video: { videoId: VID, startSeconds: 45 } });
    expect(at(`https://www.youtube.com/watch?v=${VID}#t=1m30s`)).toEqual({ ok: true, video: { videoId: VID, startSeconds: 90 } });
    expect(at(`https://youtu.be/${VID}?t=0`)).toEqual({ ok: true, video: { videoId: VID, startSeconds: null } });
    expect(at(`https://video.example.test/watch?v=${VID}`)).toEqual({ ok: false, message: MATCH_VIDEO_MESSAGES.link });
    expect(at(`https://youtu.be/${VID}?t=soon`)).toEqual({ ok: false, message: MATCH_VIDEO_MESSAGES.start });
    expect(at(`https://youtu.be/${VID}?t=90000`)).toEqual({ ok: false, message: MATCH_VIDEO_MESSAGES.late });
    expect(['90', '90s', '1m30s', '1h2m3s', '2h', '-5', '1m30', 'x', ''].map(startSecondsFrom)).toEqual([90, 90, 90, 3723, 7200, null, null, null, null]);
  });
  it('the owner links and removes it, also on a confirmed match; nobody else can', async () => {
    const s = store();
    await publishMs(s);
    const m = (await detail(s, COMP_SEED.eventMs)).matches[0]!;
    await play(s, COMP_SEED.eventMs, m.id);
    expect(ok(await s.competitionSetMatchVideo(OWNER, { matchId: m.id, url: `https://youtu.be/${VID}?t=1m30s`, reason: R }))).toEqual({ id: m.id, video: { videoId: VID, startSeconds: 90 } });
    expect((await detail(s, COMP_SEED.eventMs)).matches.map((x) => x.video)).toEqual([{ videoId: VID, startSeconds: 90 }, null, null]);
    expect(await s.competitionSetMatchVideo(OWNER, { matchId: m.id, url: 'demo', reason: R })).toMatchObject({ ok: false, code: 'INVALID', errors: { url: MATCH_VIDEO_MESSAGES.link } });
    expect(await s.competitionSetMatchVideo(OWNER, { matchId: 'x', url: VID, reason: R })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    const organizer = previewAs(s, 'organizer');
    expect(await organizer.client.competitionSetMatchVideo(organizer.actor, { matchId: m.id, url: null, reason: R })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await organizer.client.competitionSetPlayerPagesPublic(organizer.actor, { on: true, reason: R })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    ok(await s.competitionSetMatchVideo(OWNER, { matchId: m.id, url: null, reason: R }));
    expect((await detail(s, COMP_SEED.eventMs)).matches[0]!.video).toBeNull();
    s.state.suppressions.push({ id: 'sup', kind: 'youtube_id', key: VID, reason: R, releasedAt: null, affectedPlayerIds: [], affectedVideoIds: [], affectedTournamentIds: [], pairedIds: [] });
    expect(await s.competitionSetMatchVideo(OWNER, { matchId: m.id, url: VID, reason: R })).toMatchObject({ ok: false, errors: { form: expect.stringContaining('removed on request') } });
  });
});

describe('the paid mark (D-159) and the player pages switch', () => {
  it('the owner and the assigned organizer see and set the mark; a scorer never sees it', async () => {
    const s = store();
    const entryId = (await detail(s, COMP_SEED.eventMs)).entries[0]!.id;
    expect((await detail(s, COMP_SEED.eventMs)).entries.every((e) => e.payment === 'pending')).toBe(true);
    const org = previewAs(s, 'organizer');
    expect(ok(await org.client.competitionSetEntryPayment(org.actor, { entryId, status: 'paid', reason: R }))).toEqual({ id: entryId, status: 'paid' });
    expect(ok(await org.client.competitionEvent({ eventId: COMP_SEED.eventMs })).entries.find((e) => e.id === entryId)!.payment).toBe('paid');
    const sco = previewAs(s, 'scorer');
    expect(ok(await sco.client.competitionEvent({ eventId: COMP_SEED.eventMs })).entries.some((e) => 'payment' in e)).toBe(false);
    expect(await sco.client.competitionSetEntryPayment(sco.actor, { entryId, status: 'waived', reason: R })).toMatchObject({ code: 'FORBIDDEN' });
    expect(await sco.client.competitionGetConflicts(sco.actor, { tournamentId: SEED.t1, durationMinutes: 30, restMinutes: 20 })).toMatchObject({ code: 'FORBIDDEN' });
    ok(await s.competitionSetEntryPayment(OWNER, { entryId, status: 'pending', reason: R }));
    expect(s.state.competition!.payments).toEqual({});
  });
  it('an organizer of another tournament is refused both', async () => {
    const s = store();
    const stranger = { userId: PREVIEW_STAFF.organizer, role: 'organizer' as const };
    const deps = { resolver: s.scopeDeps().resolver, assignments: async () => [{ tournamentId: SEED.t2, role: 'organizer' as const }] };
    const scoped = createScopedCompetitionStore(s, stranger, deps);
    const entryId = s.state.competition!.entries[0]!.id;
    expect(await scoped.competitionSetEntryPayment(stranger, { entryId, status: 'paid', reason: R })).toMatchObject({ code: 'FORBIDDEN' });
    expect(await scoped.competitionGetConflicts(stranger, { tournamentId: SEED.t1, durationMinutes: 30, restMinutes: 20 })).toMatchObject({ code: 'FORBIDDEN' });
  });
  it('player pages are off until the owner switches them on', async () => {
    const s = store();
    expect(ok(await s.competitionSettings()).playerPagesPublic).toBe(false);
    expect(ok(await s.competitionSetPlayerPagesPublic(OWNER, { on: true, reason: R }))).toEqual({ on: true });
    expect(ok(await s.competitionSettings()).playerPagesPublic).toBe(true);
  });
});

describe('draws: the stored number, the notes, districts', () => {
  it('a swap by hand keeps how many go through', async () => {
    const s = store();
    const { eventId, drawId } = await groupsEvent(s, 1);
    expect((await detail(s, eventId)).draw!.advancePerGroup).toBe(1);
    ok(await s.competitionSwapDrawPlaces(OWNER, { eventId, drawId, a: 1, b: 4, reason: R }));
    expect((await detail(s, eventId)).draw!.advancePerGroup).toBe(1);
  });
  const event: CompEventRow = { id: 'ev', tournamentId: 't', category: 'MS', ageGroup: null, isJunior: false, format: 'knockout', ruleset: RULES, capacity: null, status: 'open' };
  const entries = (n: number, seeds: number): CompEntryRow[] => Array.from({ length: n }, (_, i) => ({ id: `e${String(i + 1).padStart(2, '0')}`, eventId: 'ev', players: [`p${i + 1}`], seed: i < seeds ? i + 1 : null, status: 'confirmed' }));
  const players = (n: number, district: (i: number) => string | null): Map<string, CompPlayerRef> =>
    new Map(Array.from({ length: n }, (_, i) => [`p${i + 1}`, { id: `p${i + 1}`, displayName: `Demo ${i + 1}`, ageStatus: 'adult_confirmed', academy: null, district: district(i) }]));
  it('says when more seeds are used than the BWF allows, and still makes the draw', () => {
    const plan = (seeds: number) => planDraw(event, entries(8, 4), new Map(), { seed: 1, separateClubs: false, seeds });
    const note = 'This draw uses 4 seeds. The BWF allows up to 2 for 8 entries.';
    expect(plan(4)).toMatchObject({ ok: true, notes: expect.arrayContaining([note]) });
    const two = plan(2);
    expect(two.ok && two.notes.join(' ')).not.toContain('BWF');
  });
  it('keeps districts apart only when asked, and says when it cannot', () => {
    // seeds 1 and 2 sit on fixed lines; each pair of players shares a district
    const people = players(8, (i) => `District ${i % 4}`);
    const clashes = (separateDistricts: boolean, seed: number): number => {
      const p = planDraw(event, entries(8, 0), people, { seed, separateClubs: false, separateDistricts, seeds: 0 });
      if (!p.ok) throw new Error(p.reasons.join(' '));
      const of = (i: number) => people.get(`p${Number(p.slots[i]!.entryId!.slice(1))}`)!.district;
      return [0, 2, 4, 6].filter((i) => of(i) === of(i + 1)).length;
    };
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    expect(seeds.some((x) => clashes(false, x) > 0)).toBe(true);
    expect(seeds.every((x) => clashes(true, x) === 0)).toBe(true);
    const same = planDraw(event, entries(4, 0), players(4, () => 'Demo'), { seed: 1, separateClubs: false, separateDistricts: true, seeds: 0 });
    expect(same).toMatchObject({ ok: true, notes: expect.arrayContaining(['2 first-round matches pair two players of one district. You can swap places by hand.']) });
  });
});

describe('the knockout after the groups makes itself (D-161)', () => {
  it('is blocked with a plain sentence when the number is not stored; the confirmation stands and the button still works', async () => {
    const s = store();
    const { eventId, drawId } = await groupsEvent(s);
    const { group, result } = await finishGroups(s, eventId, drawId);
    s.state.competition!.draws.find((d) => d.eventId === eventId)!.advancePerGroup = null;
    for (const m of group.slice(0, -1)) expect((await play(s, eventId, m.id, result(m))).knockout).toBeNull();
    expect((await play(s, eventId, group.at(-1)!.id, result(group.at(-1)!))).knockout).toEqual({ blocked: KNOCKOUT_NEEDS_NUMBER });
    expect((await detail(s, eventId)).matches.every((m) => m.confirmed)).toBe(true);
    expect(ok(await s.competitionMakeKnockout(OWNER, { eventId, advancePerGroup: 2, reason: R }))).toEqual({ created: 3 });
    expect(await s.competitionMakeKnockout(OWNER, { eventId, advancePerGroup: 2, reason: R })).toMatchObject({ ok: false, errors: { form: 'This event already has knockout matches.' } });
  });
  it('a qualifier who withdrew and a tie both stop it', async () => {
    const s = store();
    const { eventId, drawId } = await groupsEvent(s);
    const { group, result } = await finishGroups(s, eventId, drawId);
    const winner = (await detail(s, eventId)).draw!.slots[0]!.entryId!;
    for (const m of group.slice(0, -1)) await play(s, eventId, m.id, result(m));
    const last = await record(s, eventId, group.at(-1)!.id, result(group.at(-1)!));
    ok(await s.competitionWithdrawEntry(OWNER, { entryId: winner, reason: R }));
    const c = ok(await s.competitionConfirmResult(OWNER, { matchId: group.at(-1)!.id, expectedRevision: last.revision, reason: R }));
    expect(c.confirmed).toBe(true);
    expect(c.knockout).toEqual({ blocked: 'The entry in place 1 of group A has withdrawn. Choose who takes the place on the Draw tab.' });
    expect((await detail(s, eventId)).matches.every((m) => m.roundCode === 'group')).toBe(true);
    // the third of the group takes the place; nobody else may, and the withdrawn one never
    const third = (await detail(s, eventId)).draw!.slots[2]!.entryId!;
    const make = (entryId: string) => s.competitionMakeKnockout(OWNER, { eventId, advancePerGroup: 2, places: [{ group: 'A', place: 1, entryId }], reason: R });
    expect(await make(winner)).toMatchObject({ ok: false, errors: { form: expect.stringContaining('cannot take it') } });
    expect(ok(await make(third))).toEqual({ created: 3 });
    expect((await detail(s, eventId)).matches.filter((m) => m.roundCode === 'SF').flatMap((m) => [m.sideA, m.sideB])).toContain(third);

    // a circle of equal wins in one group: 1 beats 2, 2 beats 3, 3 beats 1
    const t = store();
    const two = await groupsEvent(t);
    const g2 = await finishGroups(t, two.eventId, two.drawId);
    const slots = (await detail(t, two.eventId)).draw!.slots;
    const circle = new Set([`${slots[0]!.entryId}>${slots[1]!.entryId}`, `${slots[1]!.entryId}>${slots[2]!.entryId}`, `${slots[2]!.entryId}>${slots[0]!.entryId}`]);
    let knockout: unknown;
    for (const m of g2.group) {
      const aWins = m.groupLabel !== 'A' ? g2.result(m) : circle.has(`${m.sideA}>${m.sideB}`) ? {} : { games: GAME.map((g) => ({ a: g.b, b: g.a })) };
      knockout = (await play(t, two.eventId, m.id, aWins)).knockout;
    }
    expect(knockout).toEqual({ blocked: expect.stringMatching(/^Group A has a tie for place 1/) });
    // lots: one entry for each place, both from the tie
    const lots = (one: string, two_: string) => t.competitionMakeKnockout(OWNER, { eventId: two.eventId, advancePerGroup: 2, places: [{ group: 'A', place: 1, entryId: one }, { group: 'A', place: 2, entryId: two_ }], reason: R });
    const [x, y, , other] = slots.map((q) => q.entryId!);
    expect(await lots(x!, x!)).toMatchObject({ ok: false, errors: { form: expect.stringContaining('two places') } });
    expect(await lots(x!, other!)).toMatchObject({ ok: false });
    expect(await t.competitionMakeKnockout(OWNER, { eventId: two.eventId, advancePerGroup: 2, places: [{ group: 'B', place: 1, entryId: other! }], reason: R })).toMatchObject({ ok: false });
    expect(ok(await lots(y!, x!))).toEqual({ created: 3 });
  });
  it('is stored all or nothing: one bad match and no match is added', async () => {
    const s = store();
    const { eventId, drawId } = await groupsEvent(s);
    const { group, result } = await finishGroups(s, eventId, drawId);
    for (const m of group) {
      // a rejected save must leave no half-made knockout behind
      if (m === group.at(-1)) s.state.competition!.matches.push({ ...s.state.competition!.matches.find((x) => x.id === m.id)!, id: crypto.randomUUID(), matchNumber: 8, sideA: null, sideB: null, winnerSide: null, status: 'completed', confirmed: true });
      const { knockout } = await play(s, eventId, m.id, result(m));
      if (m === group.at(-1)) expect(knockout).toEqual({ blocked: expect.stringContaining('already used in this event') });
    }
    expect((await detail(s, eventId)).matches.filter((m) => m.roundCode !== 'group')).toEqual([]);
  });
  it('an abandoned match cannot be confirmed (nobody could go on), and a new result can', async () => {
    const s = store();
    await publishMs(s);
    const m = (await detail(s, COMP_SEED.eventMs)).matches[0]!;
    const rec = await record(s, COMP_SEED.eventMs, m.id, { status: 'abandoned', games: [] });
    expect(await s.competitionConfirmResult(OWNER, { matchId: m.id, expectedRevision: rec.revision, reason: R })).toEqual({ ok: false, code: 'INVALID', errors: { form: ABANDONED_NOT_CONFIRMED } });
    expect((await play(s, COMP_SEED.eventMs, m.id)).advanced).toHaveLength(1);
  });
});

describe('planning (the planner)', () => {
  const windows = [{ date: '2026-11-07', start: '09:00', end: '18:00' }];
  const plan = { tournamentId: SEED.t1, windows, durationMinutes: 30, restMinutes: 20, reason: R };
  const saveTime = async (s: MemoryAdminStore, eventId: string, matchId: string, scheduledAt: string, courtId: string | null) => {
    const m = (await detail(s, eventId)).matches.find((x) => x.id === matchId)!;
    ok(await s.competitionSaveMatch(OWNER, { id: m.id, expectedRevision: m.revision, eventId, roundCode: m.roundCode, matchNumber: m.matchNumber, groupLabel: m.groupLabel, sideA: m.sideA, sideB: m.sideB, scheduledAt, courtId, reason: R }));
  };
  it('leaves a match that has a time and a court where it is, and plans it again only when asked', async () => {
    const s = store();
    await publishMs(s);
    const [sf1, sf2, final] = (await detail(s, COMP_SEED.eventMs)).matches;
    // 12:00 in India
    await saveTime(s, COMP_SEED.eventMs, sf1!.id, '2026-11-07T06:30:00.000Z', COMP_SEED.court2);
    const p = ok(await s.competitionSchedule(OWNER, { ...plan, save: false }));
    expect(p.placed.map((x) => x.matchId).sort()).toEqual([sf2!.id, final!.id].sort());
    expect(Object.keys(p.revisions).sort()).toEqual([sf2!.id, final!.id].sort());
    // the final still waits for the semi-final that keeps its time
    expect(p.placed.find((x) => x.matchId === final!.id)!.start).toBe('2026-11-07T07:20:00.000Z');
    expect(p.conflicts).toEqual([]);
    expect(ok(await s.competitionSchedule(OWNER, { ...plan, save: true, expected: p.revisions })).saved).toBe(2);
    expect((await detail(s, COMP_SEED.eventMs)).matches[0]!.scheduledAt).toBe('2026-11-07T06:30:00.000Z');
    expect(ok(await s.competitionSchedule(OWNER, { ...plan, save: false }))).toMatchObject({ placed: [], unplaced: [], problems: [NOTHING_TO_PLACE] });
    const again = ok(await s.competitionSchedule(OWNER, { ...plan, moveScheduled: true, save: false }));
    expect(again.placed).toHaveLength(3);
    expect(again.placed.find((x) => x.matchId === sf1!.id)!.start).toBe('2026-11-07T03:30:00.000Z');
  });
  it('fits new matches around fixed ones it cannot give the engine: partly outside the hours, or on a court that is not ticked', async () => {
    const s = store();
    await publishMs(s);
    const [sf1, sf2] = (await detail(s, COMP_SEED.eventMs)).matches;
    // 08:45 to 09:15 on court 1, before the hours start
    await saveTime(s, COMP_SEED.eventMs, sf1!.id, '2026-11-07T03:15:00.000Z', COMP_SEED.court1);
    const p = ok(await s.competitionSchedule(OWNER, { ...plan, courtIds: [COMP_SEED.court1], save: false }));
    expect(p.placed.find((x) => x.matchId === sf2!.id)!.start).toBe('2026-11-07T03:45:00.000Z');
    expect(p.conflicts).toEqual([]);
  });
  it('plans the knockout of a groups event in order: the final after both semi-finals', async () => {
    const s = store();
    const { eventId, drawId } = await groupsEvent(s);
    const { group, result } = await finishGroups(s, eventId, drawId);
    for (const m of group) await play(s, eventId, m.id, result(m));
    const p = ok(await s.competitionSchedule(OWNER, { ...plan, eventIds: [eventId], save: false }));
    const at = (code: string) => p.placed.filter((x) => x.label.includes(` ${code} `));
    expect([at('SF').length, at('F').length]).toEqual([2, 1]);
    expect(Date.parse(at('F')[0]!.start)).toBeGreaterThanOrEqual(Math.max(...at('SF').map((x) => Date.parse(x.end))) + 20 * 60_000);
  });
  it('a knockout added by hand waits round by round, and for the group matches still open', () => {
    const event: CompEventRow = { id: 'ev', tournamentId: 't', category: 'MS', ageGroup: null, isJunior: false, format: 'groups_knockout', ruleset: RULES, capacity: null, status: 'open' };
    const slots = ['a1', 'a2', 'b1', 'b2'].map((entryId, i) => ({ position: i + 1, entryId, group: i < 2 ? 'A' : 'B' }));
    const row = (n: number, roundCode: CompMatchRow['roundCode'], confirmed = false): CompMatchRow => ({ id: `m${n}`, eventId: 'ev', roundCode, matchNumber: n, groupLabel: roundCode === 'group' ? 'A' : null, sideA: null, sideB: null, scheduledAt: null, courtId: null, status: 'scheduled', winnerSide: null, confirmed, revision: 1 });
    const rows = [row(1, 'group', true), row(2, 'group'), row(10, 'SF'), row(11, 'SF'), row(12, '3P'), row(13, 'F')];
    expect(Object.fromEntries(eventFeeders(event, slots, [], rows))).toEqual({ 10: [2], 11: [2], 12: [10, 11], 13: [10, 11] });
    expect(eventFeeders({ ...event, format: 'round_robin' }, slots, [], rows).size).toBe(0);
  });
});

describe('the scoring rules lock while a match is scored live', () => {
  const change = async (s: MemoryAdminStore) => {
    const e = (await detail(s, COMP_SEED.eventMs)).event;
    return s.competitionSaveEvent(OWNER, { id: e.id, tournamentId: e.tournamentId, category: e.category, ageGroup: e.ageGroup, format: e.format, ruleset: { ...RULES, gamesToWin: 1 }, capacity: e.capacity, status: e.status, reason: R });
  };
  it('refuses a live or paused match and one with taps in the log; allows it before play', async () => {
    for (const how of ['live', 'paused', 'taps', 'none'] as const) {
      const s = store();
      await publishMs(s);
      const m = s.state.competition!.matches[0]!;
      if (how === 'live' || how === 'paused') m.status = how;
      if (how === 'taps') {
        ok(await s.liveScoringStatus(OWNER, { matchId: m.id, action: 'start', endStatus: null, retiringSide: null, expectedRevision: m.revision, reason: R } as never));
        ok(await s.liveScoringScore(OWNER, { matchId: m.id, kind: 'rally', side: 'A', key: 'demo-tap-0001', expectedSeq: 0 } as never));
        s.state.competition!.matches[0]!.status = 'scheduled';
      }
      const r = await change(s);
      if (how === 'none') expect(r.ok).toBe(true);
      else expect(r, how).toMatchObject({ ok: false, code: 'INVALID', errors: { form: expect.stringContaining('live scoring') } });
    }
  });
});

describe('the clash report', () => {
  const m = (id: string, over: Partial<CompMatchRow> = {}): CompMatchRow => ({ id, eventId: 'ev', roundCode: 'R16', matchNumber: Number(id.slice(1)), groupLabel: null, sideA: null, sideB: null, scheduledAt: null, courtId: null, status: 'scheduled', winnerSide: null, confirmed: false, revision: 1, ...over });
  const run = (matches: CompMatchRow[], over: Partial<ConflictInput> = {}) =>
    scheduleConflicts({
      matches,
      entryPlayers: new Map([['s1', ['p1']], ['s2', ['p2']], ['d1', ['p1', 'p3']], ['s4', ['p4']]]),
      names: new Map([['p1', 'Demo Asha'], ['p2', 'Demo Bala'], ['p3', 'Demo Chitra']]),
      courts: new Map([['c1', 'Court 1'], ['c2', 'Court 2']]),
      feeders: new Map(),
      label: (x) => `Match ${x.id}`,
      durationMinutes: 30,
      restMinutes: 20,
      ...over,
    });
  const T = (hm: string) => `2026-11-07T${hm}:00.000Z`;
  it('names a player in two matches at once across events, also when one has no court', () => {
    expect(run([m('m1', { sideA: 's1', courtId: 'c1', scheduledAt: T('04:00') }), m('m2', { sideB: 'd1', scheduledAt: T('04:10') })])).toEqual({
      matches: 2,
      conflicts: [{ kind: 'player_overlap', matchIds: ['m1', 'm2'], message: 'Demo Asha has two matches at the same time: Match m1 (Court 1, 2026-11-07 09:30) and Match m2 (no court, 2026-11-07 09:40).' }],
    });
  });
  it('reports short rest, a court booked twice, and a match before the one that feeds it', () => {
    const rest = run([m('m2', { sideA: 'd1', courtId: 'c2', scheduledAt: T('04:40') }), m('m1', { sideA: 's1', courtId: 'c1', scheduledAt: T('04:00') })]);
    expect(rest.conflicts).toEqual([{ kind: 'short_rest', matchIds: ['m1', 'm2'], message: 'Demo Asha gets only 10 minutes of rest between Match m1 (Court 1, 2026-11-07 09:30) and Match m2 (Court 2, 2026-11-07 10:10). The rest you set is 20 minutes.' }]);
    expect(run([m('m1', { courtId: 'c1', scheduledAt: T('04:00') }), m('m2', { courtId: 'c1', scheduledAt: T('04:29') })]).conflicts.map((c) => c.kind)).toEqual(['court_overlap']);
    // back to back on one court is fine, and so is exactly the rest that was set
    expect(run([m('m1', { sideA: 's1', courtId: 'c1', scheduledAt: T('04:00') }), m('m2', { sideA: 's2', courtId: 'c1', scheduledAt: T('04:30') }), m('m3', { sideA: 's1', courtId: 'c1', scheduledAt: T('05:00') })]).conflicts).toEqual([]);
    const order = run([m('m1', { courtId: 'c1', scheduledAt: T('05:00') }), m('m2', { courtId: 'c2', scheduledAt: T('04:00') })], { feeders: new Map([['m2', ['m1']]]) });
    expect(order.conflicts).toEqual([{ kind: 'order', matchIds: ['m1', 'm2'], message: 'Match m2 (Court 2, 2026-11-07 09:30) starts before Match m1 (Court 1, 2026-11-07 10:30) has ended, but its players come from that match.' }]);
  });
  it('never throws: bad times, the same match twice, odd settings; finished and postponed matches are left out', () => {
    const same = m('m1', { sideA: 's1', courtId: 'c1', scheduledAt: T('04:00') });
    expect(run([same, same, m('m2', { scheduledAt: 'soon' }), m('m3', { ...same, id: 'm3', status: 'completed' }), m('m4', { ...same, id: 'm4', status: 'postponed' })], { durationMinutes: Number.NaN, restMinutes: -5 })).toEqual({ matches: 1, conflicts: [] });
    expect(run([])).toEqual({ matches: 0, conflicts: [] });
  });
  it('through the store it reads every event of the saved schedule and changes nothing', async () => {
    const s = store();
    await publishMs(s);
    const at = { scheduledAt: T('04:00') };
    const [a, b, f] = s.state.competition!.matches;
    Object.assign(a!, at, { courtId: COMP_SEED.court1 });
    Object.assign(b!, at, { courtId: COMP_SEED.court1 });
    Object.assign(f!, { scheduledAt: T('04:40'), courtId: COMP_SEED.court2 });
    const audits = s.state.audit.length;
    const r = ok(await s.competitionGetConflicts(OWNER, { tournamentId: SEED.t1, durationMinutes: 30, restMinutes: 20 }));
    expect(r.matches).toBe(3);
    expect(r.conflicts.map((c) => c.kind)).toEqual(['court_overlap', 'short_rest', 'short_rest']);
    expect(r.conflicts[1]!.message).toMatch(/^The winner gets only 10 minutes of rest between MS SF match \d/);
    expect(s.state.audit.length).toBe(audits);
    expect(await s.competitionGetConflicts(OWNER, { tournamentId: 'x', durationMinutes: 30, restMinutes: 20 })).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe("the tournament's own rules and the last day to register", () => {
  it('checks the text and the date', () => {
    expect(validateTournamentRules({ rulesText: '  Shuttles: feather.\r\nReport 15 minutes early. ', registrationDeadline: '2026-11-01' })).toEqual({ ok: true, rules: { rulesText: 'Shuttles: feather.\nReport 15 minutes early.', registrationDeadline: '2026-11-01' } });
    expect(validateTournamentRules({ rulesText: ' ', registrationDeadline: '' })).toEqual({ ok: true, rules: { rulesText: null, registrationDeadline: null } });
    for (const bad of ['2026-02-30', '1-11-2026', '0026-11-01']) expect(validateTournamentRules({ registrationDeadline: bad })).toMatchObject({ ok: false, fieldErrors: { registrationDeadline: expect.any(String) } });
    expect(rulesTextProblem('x '.repeat(1499))).toBeNull();
    expect(validateTournamentRules({ rulesText: 'word '.repeat(700) })).toMatchObject({ ok: false, fieldErrors: { rulesText: 'The rules must be 3000 characters or fewer.' } });
  });
  it('finds a contact detail anywhere in a long text, whole words only', () => {
    const phone = ['90000', '00000'].join(' ');
    const filler = (n: number) => 'shuttle '.repeat(n);
    // every place around the cut between two pieces
    for (let n = 60; n < 110; n += 1) {
      expect(rulesTextProblem(`${filler(n)}fake [ at ] example${filler(n)}`), `at ${n}`).toBe('email');
      expect(rulesTextProblem(`${filler(n)}www.example.com ${filler(n)}`), `web ${n}`).toBe('link');
      expect(rulesTextProblem(`${filler(n)}${phone} ${filler(n)}`), `phone ${n}`).toBe('phone');
      expect(rulesTextProblem(`${filler(n)}end.information ${filler(n)}`), `plain ${n}`).toBeNull();
    }
  });
  it('the deadline day itself still counts', () => {
    expect(registrationDeadlinePassed('2026-11-01', '2026-11-01')).toBe(false);
    expect(registrationDeadlinePassed('2026-11-01', '2026-11-02')).toBe(true);
    expect(registrationDeadlinePassed(null, '2026-11-02')).toBe(false);
  });
  it('is stored by the owner and read back; a phone number is refused', async () => {
    const s = store();
    const save = (rulesText: string | null, registrationDeadline: string | null) => s.setTournamentRules(OWNER, { tournamentId: SEED.t1, rulesText, registrationDeadline, reason: R });
    expect(ok(await s.getTournamentRules({ tournamentId: SEED.t1 }))).toEqual({ rulesText: null, registrationDeadline: null });
    expect(ok(await save('Feather shuttles.', '2026-11-01'))).toEqual({ changed: ['rulesText', 'registrationDeadline'] });
    expect(ok(await save('Feather shuttles.', null))).toEqual({ changed: ['registrationDeadline'] });
    expect(ok(await s.getTournamentRules({ tournamentId: SEED.t1 }))).toEqual({ rulesText: 'Feather shuttles.', registrationDeadline: null });
    expect(await save(`Call ${['90000', '00000'].join('')}`, null)).toMatchObject({ ok: false, code: 'INVALID', errors: { rulesText: expect.stringContaining('phone number') } });
  });
});

describe('over Supabase, before and after 0037 is applied', () => {
  const T1 = '20000000-0000-4000-8000-000000000001';
  const EV = '81000000-0000-4000-8000-000000000001';
  const D1 = '86000000-0000-4000-8000-000000000001';
  const ids = [1, 2, 3, 4].map((n) => `82000000-0000-4000-8000-00000000000${n}`);
  const event = { id: EV, tournament_id: T1, category: 'MS', age_group: null, is_junior: false, format: 'groups_knockout', ruleset: RULES, capacity: 8, status: 'open' };
  const slots = ids.map((entry_id, i) => ({ position: i + 1, entry_id, group_label: i < 2 ? 'A' : 'B' }));
  const base = {
    tournament_events: [event],
    tournaments: [{ id: T1, name: 'Demo Open Cup', level: null, start_date: null, end_date: null, is_minor_signal: false, status: 'published', slug: 'demo-open-cup' }],
    event_entries: ids.map((id, i) => ({ id, event_id: EV, player1_id: `p${i}`, player2_id: null, seed: null, status: 'confirmed' })),
    draw_slots: slots,
    competition_settings: [{ rankings_public: false, registration_enabled: false, ranking_points_table: null, ranking_points_approved_at: null }],
  };
  /** A database without 0037: the new tables, columns and functions do not exist, and admin_save_draw refuses the new key. */
  function fake(tables: Record<string, unknown[]>, opts: { applied: boolean; down?: string } = { applied: true }) {
    const rpcs: [string, any][] = [];
    const missing = (code: string, status = 404) => new Response(JSON.stringify({ code, message: 'Could not find it in the schema cache' }), { status });
    const f = (async (url: string, init: RequestInit) => {
      const u = new URL(url);
      const name = u.pathname.split('/').pop()!;
      if (name === opts.down) return new Response('{}', { status: 500 });
      if (u.pathname.includes('/rpc/')) {
        const body = JSON.parse(init.body as string);
        rpcs.push([name, body]);
        if (!opts.applied && name === 'admin_save_draw' && 'advancePerGroup' in body.p_record) return new Response(JSON.stringify({ code: '22023', message: 'INVALID: unknown draw field advancePerGroup' }), { status: 400 });
        if (!opts.applied && name !== 'admin_save_draw') return missing('PGRST202');
        const out: Record<string, unknown> = { admin_save_draw: { id: D1, status: 'draft', slots: 4 }, admin_make_knockout: { eventId: EV, created: 1 }, admin_set_tournament_rules: { id: T1, changed: ['rulesText'] } };
        return new Response(JSON.stringify(out[name] ?? {}), { status: 200 });
      }
      if (!opts.applied && ['competition_match_videos', 'competition_entry_payments', 'tournament_rules'].includes(name)) return missing('PGRST205');
      if (!opts.applied && /advance_per_group|player_pages_public/.test(u.search)) return missing('42703', 400);
      return new Response(JSON.stringify(tables[name] ?? []), { status: 200 });
    }) as unknown as typeof fetch;
    return { rpcs, store: createSupabaseAdminStore({ url: 'https://fakeref.supabase.co', secretKey: ['sb', 'secret', 'FAKE'].join('_'), fetch: f, now: () => NOW }) };
  }
  const draft = { ...base, draws: [{ id: D1, event_id: EV, seed: 5, status: 'draft', published_at: null, advance_per_group: 1 }] };

  it('reads the number, the videos, the marks and the switch', async () => {
    const M = '85000000-0000-4000-8000-000000000001';
    const { store: s } = fake({
      ...draft,
      competition_matches: [{ id: M, event_id: EV, round_code: 'group', match_number: 1, group_label: 'A', side_a_entry: ids[0], side_b_entry: ids[1], scheduled_at: null, court_id: null, status: 'scheduled', winner_side: null, confirmed: false, revision: 1 }],
      competition_match_videos: [{ match_id: M, video_id: VID, start_seconds: 90 }],
      competition_entry_payments: [{ entry_id: ids[0], status: 'paid' }],
      competition_settings: [{ ...base.competition_settings[0], player_pages_public: true }],
    });
    const d = ok(await s.competitionEvent({ eventId: EV }, OWNER));
    expect(d.draw!.advancePerGroup).toBe(1);
    expect(d.matches[0]!.video).toEqual({ videoId: VID, startSeconds: 90 });
    expect(d.entries.map((e) => e.payment)).toEqual(['paid', 'pending', 'pending', 'pending']);
    expect(ok(await s.competitionSettings()).playerPagesPublic).toBe(true);
    expect(ok(await s.competitionTournaments())[0]!.slug).toBe('demo-open-cup');
  });
  it('works without 0037: nothing breaks, a groups draw is saved without the number, a new button says why it cannot', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { store: s, rpcs } = fake({ ...base, draws: [{ id: D1, event_id: EV, seed: 5, status: 'draft', published_at: null }] }, { applied: false });
    const d = ok(await s.competitionEvent({ eventId: EV }, OWNER));
    expect(d.draw).toMatchObject({ advancePerGroup: null, slots: expect.any(Array) });
    expect(d.entries.every((e) => e.payment === 'pending')).toBe(true);
    expect(ok(await s.competitionSettings()).playerPagesPublic).toBe(false);
    expect(ok(await s.getTournamentRules({ tournamentId: T1 }))).toEqual({ rulesText: null, registrationDeadline: null });
    ok(await s.competitionGenerateDraw(OWNER, { eventId: EV, seed: 5, separateClubs: false, seeds: 0, groupCount: 2, advancePerGroup: 1, reason: R }));
    expect(rpcs.map(([n, b]) => [n, Object.keys(b.p_record).sort()])).toEqual([['admin_save_draw', ['advancePerGroup', 'seed', 'slots']], ['admin_save_draw', ['seed', 'slots']]]);
    expect(await s.competitionSetEntryPayment(OWNER, { entryId: ids[0]!, status: 'paid', reason: R })).toEqual({ ok: false, code: 'BACKEND_ERROR', errors: { form: DATABASE_UPDATE_NEEDED } });
    expect(await s.setTournamentRules(OWNER, { tournamentId: T1, rulesText: 'Demo rules', registrationDeadline: null, reason: R })).toEqual({ ok: false, code: 'BACKEND_ERROR', errors: { form: DATABASE_UPDATE_NEEDED } });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('a failed read is not taken for "nothing stored" where saving would then lose it', async () => {
    expect(await fake(draft, { applied: true, down: 'tournament_rules' }).store.getTournamentRules({ tournamentId: T1 })).toMatchObject({ ok: false, code: 'BACKEND_ERROR' });
    expect(await fake(draft, { applied: true, down: 'draws' }).store.competitionEvent({ eventId: EV }, OWNER)).toMatchObject({ ok: false, code: 'BACKEND_ERROR' });
  });
  it('a swap sends the stored number on; each write calls its function with the verified actor', async () => {
    const { store: s, rpcs } = fake(draft);
    ok(await s.competitionSwapDrawPlaces(OWNER, { eventId: EV, drawId: D1, a: 1, b: 3, reason: R }));
    ok(await s.competitionSetEntryPayment(OWNER, { entryId: ids[0]!, status: 'waived', reason: R }));
    ok(await s.competitionSetPlayerPagesPublic(OWNER, { on: true, reason: R }));
    expect(ok(await s.setTournamentRules(OWNER, { tournamentId: T1, rulesText: ' Demo rules ', registrationDeadline: '2026-11-01', reason: R }))).toEqual({ changed: ['rulesText'] });
    expect(rpcs[0]).toEqual(['admin_save_draw', { p_actor: OWNER.userId, p_event: EV, p_record: { seed: 5, slots: expect.any(Array), advancePerGroup: 1 }, p_reason: R }]);
    expect(rpcs.slice(1)).toEqual([
      ['admin_set_entry_payment', { p_actor: OWNER.userId, p_entry: ids[0], p_status: 'waived', p_reason: R }],
      ['admin_set_player_pages_public', { p_actor: OWNER.userId, p_on: true, p_reason: R }],
      ['admin_set_tournament_rules', { p_actor: OWNER.userId, p_id: T1, p_rules: 'Demo rules', p_deadline: '2026-11-01', p_reason: R }],
    ]);
  });
  it('the knockout goes to admin_make_knockout in one call', async () => {
    const group = (n: number, label: string, a: number, b: number) => ({ id: `85000000-0000-4000-8000-00000000000${n}`, event_id: EV, round_code: 'group', match_number: n, group_label: label, side_a_entry: ids[a], side_b_entry: ids[b], scheduled_at: null, court_id: null, status: 'walkover', winner_side: 'A', confirmed: true, revision: 3 });
    const { store: s, rpcs } = fake({ ...draft, draws: [{ ...draft.draws[0], status: 'locked' }], competition_matches: [group(1, 'A', 0, 1), group(2, 'B', 2, 3)] });
    expect(ok(await s.competitionMakeKnockout(OWNER, { eventId: EV, advancePerGroup: 1, reason: R }))).toEqual({ created: 1 });
    expect(rpcs).toEqual([['admin_make_knockout', { p_actor: OWNER.userId, p_event: EV, p_matches: [{ roundCode: 'F', matchNumber: 3, sideA: ids[0], sideB: ids[2] }], p_reason: R }]]);
  });
});
