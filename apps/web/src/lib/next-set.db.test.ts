import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { files, ingestBatches, noteSets } from "../db/schema.js"
import { connectTestDb, disconnectTestDb, hasTestDb, resetDb, seedFile, seedNoteSet } from "../test/db.js"
import { chooseNextSet, findNextSet, type NextSetQuery } from "./next-set.js"
import type { NoteSetRankInput } from "./note-set-ranking.js"

/** The org `seedNoteSet` puts its sets in. */
const TEST_ORG_ID = "test-org"

const rank = (fileCount: number): NoteSetRankInput => ({
  status: "in_review",
  voicesFound: 0,
  voicesTotal: 0,
  fileCount,
  changedAt: 0,
})

describe("chooseNextSet", () => {
  const ranks = { small: rank(2), big: rank(9), middle: rank(5) }
  const ids = Object.keys(ranks)
  const query = (over: Partial<NextSetQuery>): NextSetQuery => ({ after: "x", left: [], sort: "pages", ...over })

  it("takes the first in the list's order, never the set it comes from", () => {
    expect(chooseNextSet(ids, ranks, query({}))).toBe("big")
    expect(chooseNextSet(ids, ranks, query({ after: "big" }))).toBe("middle")
  })

  it("comes back to a set that was left only when no other is open, the first one left first", () => {
    expect(chooseNextSet(ids, ranks, query({ after: "middle", left: ["big", "middle"] }))).toBe("small")
    expect(chooseNextSet(ids, ranks, query({ after: "small", left: ["middle", "big", "small"] }))).toBe("middle")
    expect(chooseNextSet(["small"], ranks, query({ after: "small", left: ["small"] }))).toBeNull()
  })
})

describe.skipIf(!hasTestDb)("findNextSet", () => {
  beforeAll(() => {
    connectTestDb()
  })
  afterAll(() => disconnectTestDb())
  beforeEach(async () => {
    await resetDb()
  })

  const query: NextSetQuery = { after: "none", left: [], sort: "pages" }
  type SetPatch = Partial<typeof noteSets.$inferInsert>

  /** A set with `pages` pages that wait for a verdict. */
  async function seedSet(title: string, pages: number, patch: SetPatch = {}): Promise<string> {
    const db = connectTestDb()
    const id = await seedNoteSet({ pipelineStatus: "done" })
    await db.update(noteSets).set({ title, ...patch }).where(eq(noteSets.id, id))
    for (let i = 0; i < pages; i++) {
      const page = await seedFile({ noteSetId: id, status: "done" })
      await db.update(files).set({ pageCategory: "instrument", sortOrder: i }).where(eq(files.id, page))
    }
    return id
  }

  it("answers with the first set in the member's order that has pages to review", async () => {
    const db = connectTestDb()
    const small = await seedSet("Small", 1)
    const big = await seedSet("Big", 3)
    const reviewed = await seedSet("Reviewed", 5)
    await db.update(files).set({ pageApprovedAt: new Date() }).where(eq(files.noteSetId, reviewed))
    expect((await findNextSet(TEST_ORG_ID, query))?.title).toBe("Big")
    expect((await findNextSet(TEST_ORG_ID, { ...query, after: big }))?.title).toBe("Small")
    expect((await findNextSet(TEST_ORG_ID, { ...query, after: small, left: [big] }))?.title).toBe("Big")
  })

  it("skips sets nobody can review now", async () => {
    await seedSet("Trenger tilsyn", 2, { reviewReason: "similar" })
    await seedSet("Behandles", 2, { pipelineStatus: "analyzing" })
    await seedSet("Feilet", 2, { pipelineStatus: "failed" })
    await seedSet("Lastes opp", 2, { externalIngestStatus: "queued" })
    await seedSet("Tar imot sider", 2, { uploadingUntil: new Date(Date.now() + 60_000) })
    await seedSet("Sjekkes", 2, {
      externalSyncCheck: { id: "c", startedAt: new Date().toISOString(), pages: "approved", state: "checking" },
    })
    const holder = await seedSet("Usorterte", 2)
    await connectTestDb().insert(ingestBatches).values({
      id: "batch",
      orgId: TEST_ORG_ID,
      stagingNoteSetId: holder,
      channel: "web",
      status: "grouped",
      unsortedPages: 2,
      quietAt: new Date(),
    })
    expect(await findNextSet(TEST_ORG_ID, query)).toBeNull()
    expect(await findNextSet("another-org", query)).toBeNull()
  })

  it("names the first two pages with no verdict, in the lightbox's order", async () => {
    const db = connectTestDb()
    const id = await seedSet("Loch Lomond", 5)
    const pages = await db.select({ id: files.id }).from(files).where(eq(files.noteSetId, id)).orderBy(files.sortOrder)
    const [cover, approved, horn, flute] = pages.map((p) => p.id)
    const horn1 = { name: "horn", key: "F", voice: 1 }
    const flute1 = { name: "flute", key: "C", voice: 1 }
    await db.update(files).set({ pageCategory: "cover" }).where(eq(files.id, cover))
    await db.update(files).set({ pageApprovedAt: new Date(), assignedInstrument: flute1 }).where(eq(files.id, approved))
    await db.update(files).set({ assignedInstrument: horn1 }).where(eq(files.id, horn))
    await db.update(files).set({ assignedInstrument: flute1 }).where(eq(files.id, flute))
    const next = await findNextSet(TEST_ORG_ID, query)
    // The flute stands above the horn in the voice table; the last has no voice.
    expect(next?.pages.map((p) => p.id)).toEqual([flute, horn])
  })
})
