import { MAX_ANSWER_LENGTH, TIERS } from "@/lib/game/tiers";
import type { SubmitResponse } from "@/lib/game/types";
import { matchAnswer } from "@/lib/server/bank";
import { isError, resolvePrompt } from "@/lib/server/sets";
import { sign, type Receipt } from "@/lib/server/sign";
import { recordPick } from "@/lib/server/store";

const ID = /^[A-Za-z0-9_-]{8,128}$/;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  const { answer, playerId, runId, previewCorrection } = body as Record<string, unknown>;
  if (
    typeof answer !== "string" ||
    answer.length > MAX_ANSWER_LENGTH ||
    typeof playerId !== "string" ||
    !ID.test(playerId) ||
    typeof runId !== "string" ||
    !ID.test(runId)
  ) {
    return Response.json({ error: "bad request" }, { status: 400 });
  }

  const resolved = resolvePrompt(body);
  if (isError(resolved)) return Response.json({ error: resolved.error }, { status: resolved.status });
  const { prompt, scope, game, round } = resolved;

  const receipt = (a: string | null, score: number) =>
    sign({
      v: 1,
      scope,
      game,
      round,
      playerId,
      runId,
      answer: a,
      score,
      issuedAt: Date.now(),
    } satisfies Receipt);

  const result = matchAnswer(prompt, answer);
  let res: SubmitResponse;

  if (result.kind === "fuzzy" && previewCorrection === true) {
    res = { accepted: false, correction: result.answer.answer };
  } else if (result.kind === "exact" || result.kind === "fuzzy") {
    const { answer: canonical, tier } = result.answer;
    const score = TIERS[tier].score;
    if (scope === "daily") recordPick(game, (body as { promptId: string }).promptId, canonical, playerId);
    res = { accepted: true, answer: canonical, tier, score, receipt: receipt(canonical, score) };
  } else if (result.kind === "ambiguous" && previewCorrection === true) {
    res = { accepted: false, checkSpelling: true };
  } else {
    res = { accepted: false, receipt: receipt(null, 0) };
  }
  return Response.json(res);
}
