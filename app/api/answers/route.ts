import { TIERS } from "@/lib/game/tiers";
import type { AnswerSheetEntry } from "@/lib/game/types";
import { isError, resolvePrompt } from "@/lib/server/sets";
import { verify, type RevealToken } from "@/lib/server/sign";

/** Full answer sheet for one round, once the dive is finished. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "bad request" }, { status: 400 });

  const r = body.mode === "daily" ? resolveDaily(body) : resolvePrompt(body);
  if (isError(r)) return Response.json({ error: r.error }, { status: r.status });

  const token = verify<RevealToken>(body.reveal);
  if (!token || token.kind !== "reveal" || token.game !== r.game) {
    return Response.json({ error: "finish the dive first" }, { status: 403 });
  }

  const answers: AnswerSheetEntry[] = [...r.prompt.answers].sort(
    (a, b) => TIERS[b.tier].score - TIERS[a.tier].score || a.answer.localeCompare(b.answer),
  );
  return Response.json({ promptId: body.promptId, text: r.prompt.text, answers });
}

// A daily answer sheet can be opened after midnight, when that date is already archived.
function resolveDaily(body: Record<string, unknown>) {
  const today = resolvePrompt({ ...body, mode: "daily" });
  if (!isError(today) || today.status !== 403) return today;
  return resolvePrompt({ ...body, mode: "archive" });
}
