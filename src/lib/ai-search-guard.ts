// D-147: limits for /api/ai-search, which spends the Groq quota on every call. Same-origin browsers only (a missing or foreign Origin is
// refused), a small body, and per-instance limits: 10 a minute per address and 300 an hour in all. PURE apart from the clock passed in.
export const AI_BODY_MAX = 2_048;
export const AI_PER_IP_PER_MINUTE = 10;
export const AI_ALL_PER_HOUR = 300;

export function aiOriginAllowed(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export interface AiLimiter {
  allow(ip: string | null, nowMs: number): boolean;
}

export function createAiLimiter(perIp = AI_PER_IP_PER_MINUTE, allPerHour = AI_ALL_PER_HOUR): AiLimiter {
  const perAddress = new Map<string, number[]>();
  let all: number[] = [];
  return {
    allow(ip, nowMs) {
      all = all.filter((t) => nowMs - t < 3_600_000);
      if (all.length >= allPerHour) return false;
      const key = ip ?? 'unknown';
      const mine = (perAddress.get(key) ?? []).filter((t) => nowMs - t < 60_000);
      if (mine.length >= perIp) return false;
      if (perAddress.size > 5_000) perAddress.clear();
      mine.push(nowMs);
      perAddress.set(key, mine);
      all.push(nowMs);
      return true;
    },
  };
}
