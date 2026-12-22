import { readNextSetUrl } from "@/app/_components/next-set-model"
import { getOrgId } from "@/lib/auth"
import { findNextSet } from "@/lib/next-set"

const headers = { "Cache-Control": "private, no-store" }

/**
 * The note set to review after this one, or null (lib/next-set.ts). A route
 * and not a server action: a tab's actions run one at a time, so this would
 * wait behind the saves.
 */
export async function GET(request: Request) {
  const orgId = await getOrgId()
  const query = readNextSetUrl(new URL(request.url).searchParams)
  if (!query) return Response.json({ error: "Mangler notesett" }, { status: 400, headers })
  return Response.json({ next: await findNextSet(orgId, query) }, { headers })
}
