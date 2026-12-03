import { etDateString, isValidDateString } from "@/lib/game/day";
import { ROUNDS_PER_DAY } from "@/lib/game/tiers";
import { sign, verify, type Receipt, type RevealToken } from "@/lib/server/sign";
import { recordScore } from "@/lib/server/store";

/**
 * Called when a dive ends. Checks the round receipts add up to the claimed
 * score, records daily scores for the distribution, and hands back a token
 * that unlocks the full answer sheets for this dive.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "bad request" }, { status: 400 });
  const { mode, date, playerId, runId, score, receipts, record, setToken } = body;
  if (
    typeof playerId !== "string" ||
    typeof runId !== "string" ||
    typeof score !== "number" ||
    !Array.isArray(receipts) ||
    receipts.length > ROUNDS_PER_DAY * 4
  ) {
    return Response.json({ error: "bad request" }, { status: 400 });
  }

  let game: string;
  if (mode === "unlimited") {
    if (typeof setToken !== "string") return Response.json({ error: "bad set" }, { status: 400 });
    game = setToken.split(".")[1];
  } else if ((mode === "daily" || mode === "archive") && isValidDateString(date)) {
    game = date;
  } else {
    return Response.json({ error: "bad request" }, { status: 400 });
  }

  // Best receipt per round for this player, run and game.
  const best = new Map<string, number>();
  for (const r of receipts) {
    const rc = verify<Receipt>(r);
    if (!rc || rc.playerId !== playerId || rc.runId !== runId || rc.game !== game) continue;
    best.set(rc.round, Math.max(best.get(rc.round) ?? 0, rc.score));
  }
  const verified = [...best.values()].reduce((a, b) => a + b, 0);
  if (verified !== score) {
    return Response.json({ error: "score does not match receipts" }, { status: 400 });
  }

  const reveal = sign({
    v: 1,
    kind: "reveal",
    scope: mode as RevealToken["scope"],
    game,
    playerId,
  } satisfies RevealToken);

  if (mode === "daily" && date === etDateString()) {
    return Response.json({ reveal, ...recordScore(game, playerId, score, record === true) });
  }
  return Response.json({ reveal });
}
