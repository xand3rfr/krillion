import "server-only";

// In-memory stats. Lives as long as the server process; swap for a database
// (Redis, Postgres, Vercel KV...) to keep stats across restarts and instances.

type DayStats = {
  scores: Map<string, number>; // playerId -> score
  picks: Map<string, Map<string, Set<string>>>; // promptId -> answer -> playerIds
};

const g = globalThis as unknown as { __krillionStore?: Map<string, DayStats> };
const days = (g.__krillionStore ??= new Map());

function day(date: string): DayStats {
  let d = days.get(date);
  if (!d) {
    d = { scores: new Map(), picks: new Map() };
    days.set(date, d);
  }
  return d;
}

export function recordPick(date: string, promptId: string, answer: string, playerId: string) {
  const d = day(date);
  let byAnswer = d.picks.get(promptId);
  if (!byAnswer) d.picks.set(promptId, (byAnswer = new Map()));
  for (const [a, players] of byAnswer) if (a !== answer) players.delete(playerId);
  let players = byAnswer.get(answer);
  if (!players) byAnswer.set(answer, (players = new Set()));
  players.add(playerId);
}

export function popularity(date: string): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [promptId, byAnswer] of day(date).picks) {
    out[promptId] = {};
    for (const [a, players] of byAnswer) if (players.size) out[promptId][a] = players.size;
  }
  return out;
}

export const DIST_BUCKETS = 20;

export function recordScore(date: string, playerId: string, score: number, record: boolean) {
  const d = day(date);
  if (record && !d.scores.has(playerId)) d.scores.set(playerId, score);
  const all = [...d.scores.values()];
  const dist = new Array(DIST_BUCKETS).fill(0);
  for (const s of all) dist[Math.min(DIST_BUCKETS - 1, Math.floor((s / 700) * DIST_BUCKETS))]++;
  const below = all.filter((s) => s < score).length;
  return {
    sample: all.length,
    betterThan: all.length ? (below / all.length) * 100 : 0,
    dist,
  };
}
