import { unlimitedSet } from "@/lib/server/sets";

export async function GET() {
  return Response.json(unlimitedSet(), { headers: { "Cache-Control": "no-store" } });
}
