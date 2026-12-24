// Addresses inside the admin that point at one tournament. Small and pure on purpose: the Tournaments screen reads its own address with
// it and does not have to load the competition helpers (admin JS budget).

/** What a card of the Tournaments screen can open by address: the details, the texts on its website page, or its rules. */
export const TOURNAMENT_PARTS = ['details', 'page', 'rules'] as const;
export type TournamentPart = (typeof TOURNAMENT_PARTS)[number];

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export const tournamentHash = (id: string, part: TournamentPart): string => `#/tournaments/${id}/${part}`;

/** `#/tournaments/<id>/rules` -> the tournament and the part to open; null for the plain list or anything unreadable. */
export function parseTournamentHash(hash: string): { id: string; part: TournamentPart } | null {
  const [area, id, part] = hash.replace(/^#\/?/, '').split('?')[0]!.split('/');
  if (area !== 'tournaments' || !id || !ID_RE.test(id)) return null;
  return { id, part: (TOURNAMENT_PARTS as readonly string[]).includes(part ?? '') ? (part as TournamentPart) : 'details' };
}

/** The scoring console of one tournament (D-159). */
export const scoringHash = (slug: string): string => `#/scoring/tournament/${encodeURIComponent(slug)}`;
