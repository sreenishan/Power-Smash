// The owner sets up a tournament without an organizer form (tournament management, step 1, 2026-12-17; SQL in 0028).
// PURE: shared by both admin stores. The new tournament is built by the SAME rule as an organizer submission (candidateFromSubmission,
// D-103): address, series key, year and region come out identical, and the SQL checks the record again. Unlike a submission, nothing is
// dropped quietly here: a field the rules refuse is sent back to the form, and the first day is required (it places the tournament).
import { normalizeName } from '../parser/normalize';
import { newPlayerNameProblem } from './competition/validate';
import { candidateFromSubmission, slugOptionsFor, SUBMISSION_MESSAGES, type SubmittedTournamentRecord } from './submission-candidate';

export interface NewTournamentInput {
  name: string;
  startDate: string;
  endDate?: string | null;
  venue?: string | null;
  city?: string | null;
  district?: string | null;
}

export type NewTournamentField = 'name' | 'startDate' | 'endDate' | 'venue' | 'city' | 'district';

export const NEW_TOURNAMENT_WORDS: Record<Exclude<NewTournamentField, 'name'>, string> = {
  startDate: 'Choose the first day.',
  endDate: 'The last day must be a real date on or after the first day.',
  venue: 'Keep the venue under 160 characters, plain text.',
  city: 'Keep the city under 60 characters, plain text.',
  district: 'Keep the district under 60 characters, plain text.',
};

export const NEW_TOURNAMENT_DUPLICATE = 'A tournament with the same name and year is already in the list. Find it under More, Tournaments.';

export type NewTournamentResult = { ok: true; record: SubmittedTournamentRecord } | { ok: false; errors: Partial<Record<NewTournamentField, string>> };

const payloadOf = (input: NewTournamentInput) => ({
  tournamentName: input.name,
  startDate: input.startDate,
  endDate: input.endDate ?? null,
  venue: input.venue ?? null,
  city: input.city ?? null,
  district: input.district ?? null,
});

/** Every address the record may take, so a store can ask the database about all of them in one read. */
export function newTournamentSlugOptions(input: NewTournamentInput): string[] {
  return slugOptionsFor(payloadOf(input));
}

/** The record for admin_create_tournament, or the form's errors. `slugTaken` says whether an address is already used. */
export function newTournamentRecord(input: NewTournamentInput, slugTaken: (slug: string) => boolean): NewTournamentResult {
  if (typeof input.startDate !== 'string' || input.startDate.trim() === '') return { ok: false, errors: { startDate: NEW_TOURNAMENT_WORDS.startDate } };
  const c = candidateFromSubmission(payloadOf(input), slugTaken);
  if (!c.ok) return { ok: false, errors: { name: c.reason === 'NO_NAME' ? 'Type the tournament name (2 to 120 characters).' : SUBMISSION_MESSAGES[c.reason].replace(' Add the tournament yourself instead.', ' Change the name a little.') } };
  if (c.dropped.length > 0) {
    const errors: Partial<Record<NewTournamentField, string>> = {};
    for (const f of c.dropped) errors[f] = NEW_TOURNAMENT_WORDS[f];
    return { ok: false, errors };
  }
  if (c.record.startDate === null) return { ok: false, errors: { startDate: NEW_TOURNAMENT_WORDS.startDate } };
  return { ok: true, record: c.record };
}

/** A new player's record for admin_create_player, or the sentence for the name field. */
export function newPlayerRecord(raw: string): { ok: true; record: { name: string; nameNormalized: string } } | { ok: false; error: string } {
  const problem = newPlayerNameProblem(raw);
  if (problem) return { ok: false, error: problem };
  const name = raw.trim();
  const nameNormalized = normalizeName(name);
  if (nameNormalized === null) return { ok: false, error: "Type the player's full name." };
  return { ok: true, record: { name, nameNormalized } };
}
