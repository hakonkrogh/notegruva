/**
 * "Neste notesett" (docs/use-cases.md, *From set to set*): the note set a
 * reviewer goes to when they leave the one they are on. It is the first one in
 * the home page's list, in the order the member picked there, that has pages
 * with no verdict and can be reviewed now.
 */
import { and, asc, count, eq, gt, isNull, ne, or, sql } from "drizzle-orm"
import { db } from "@/db/index"
import { files, ingestBatches, noteSets } from "@/db/schema"
import { flattenDuplicateChains, orderSetPages, pagesToReview } from "@/app/_components/lightbox-strip-model"
import type { NextSet, NextSetPage } from "@/app/_components/next-set-model"
import { readSyncCheck } from "@/app/_components/sync-check-model"
import type { AssignedInstrument, PageEntry } from "@/app/_components/types"
import { latestApprovalSql, unreviewedPagesSql } from "@/lib/note-set-review-sql"
import { rankInputOf, sortNoteSetIds, type NoteSetRankInput, type NoteSetSortKey } from "@/lib/note-set-ranking"
import { noteSetStatus, statusInputOf, type NoteSetStatus } from "@/lib/note-set-status"
import { pageImageLinks } from "@/lib/page-image-links"
import { loadVoiceValidation } from "@/lib/voice-summary"

/** How many pages' images the browser loads ahead. */
const PAGES_AHEAD = 2

/** Stages where there is nothing to review yet, or the set is leaving. */
const NOT_NOW: ReadonlySet<NoteSetStatus> = new Set(["collecting", "processing", "failed", "syncing"])

export interface NextSetQuery {
  /** The set the reviewer is on. Never the answer. */
  after: string
  /** Sets the reviewer left in this tab, the first one left first. They come
   *  after every other set, so the button never goes back and forth. */
  left: readonly string[]
  sort: NoteSetSortKey
}

/** The next one of `ids`, which all have something to review. */
export function chooseNextSet(
  ids: readonly string[],
  ranks: Readonly<Record<string, NoteSetRankInput>>,
  { after, left, sort }: NextSetQuery,
): string | null {
  const open = ids.filter((id) => id !== after)
  const fresh = sortNoteSetIds(open.filter((id) => !left.includes(id)), ranks, sort)
  return fresh[0] ?? left.find((id) => open.includes(id)) ?? null
}

export async function findNextSet(orgId: string, query: NextSetQuery): Promise<NextSet | null> {
  const [rows, batches] = await Promise.all([
    db
      .select({
        id: noteSets.id,
        title: noteSets.title,
        createdAt: noteSets.createdAt,
        pipelineStatus: noteSets.pipelineStatus,
        uploadingUntil: noteSets.uploadingUntil,
        voiceSummary: noteSets.voiceSummary,
        pagesAddedAt: noteSets.pagesAddedAt,
        externalIngestStatus: noteSets.externalIngestStatus,
        externalIngestedAt: noteSets.externalIngestedAt,
        externalSyncCheck: noteSets.externalSyncCheck,
        fileCount: count(files.id),
        unreviewedPages: unreviewedPagesSql,
        latestApprovalAt: latestApprovalSql,
        latestPageAt: sql<Date | string | null>`max(${files.createdAt})`,
      })
      .from(noteSets)
      .innerJoin(files, and(eq(files.noteSetId, noteSets.id), isNull(files.ignoredAt)))
      // Sets in "Trenger tilsyn" wait for another decision first.
      .where(and(eq(noteSets.orgId, orgId), ne(noteSets.id, query.after), isNull(noteSets.reviewReason)))
      .groupBy(noteSets.id)
      .having(gt(unreviewedPagesSql, 0)),
    // Staging sets are not note sets (lib/staging-sets.ts).
    db
      .select({ id: ingestBatches.stagingNoteSetId })
      .from(ingestBatches)
      .where(
        and(
          eq(ingestBatches.orgId, orgId),
          or(ne(ingestBatches.status, "grouped"), gt(ingestBatches.unsortedPages, 0)),
        ),
      ),
  ])
  const staging = new Set(batches.map((b) => b.id))
  const now = Date.now()
  const ranks: Record<string, NoteSetRankInput> = {}
  for (const row of rows) {
    if (staging.has(row.id)) continue
    // The archive is being read for its upload.
    if (readSyncCheck(row.externalSyncCheck, now)?.state === "checking") continue
    const input = statusInputOf(row, undefined, now)
    const status = noteSetStatus(input)
    if (NOT_NOW.has(status)) continue
    ranks[row.id] = rankInputOf(input, status, row.createdAt)
  }
  const id = chooseNextSet(Object.keys(ranks), ranks, query)
  if (id === null) return null
  const title = rows.find((r) => r.id === id)?.title?.trim() || "Uten tittel"
  return { id, title, pages: await firstPagesToReview(id) }
}

/** The pages the lightbox opens on in this set, in its own order. */
async function firstPagesToReview(noteSetId: string): Promise<NextSetPage[]> {
  const [voices, rows] = await Promise.all([
    loadVoiceValidation(noteSetId),
    db
      .select({
        id: files.id,
        originalName: files.originalName,
        status: files.status,
        sortOrder: files.sortOrder,
        duplicateOfId: files.duplicateOfId,
        ignoredAt: files.ignoredAt,
        rescanRequestedAt: files.rescanRequestedAt,
        pageApprovedAt: files.pageApprovedAt,
        pageCategory: files.pageCategory,
        assignedInstrument: files.assignedInstrument,
        updatedAt: files.updatedAt,
        cleanedBlobUrl: files.cleanedBlobUrl,
        previewBlobUrl: files.previewBlobUrl,
        displayBlobUrl: files.displayBlobUrl,
        rawBlobUrl: files.rawBlobUrl,
      })
      .from(files)
      .where(eq(files.noteSetId, noteSetId))
      .orderBy(asc(files.sortOrder), asc(files.createdAt)),
  ])
  const pages = rows.map((r): PageEntry => ({
    id: r.id,
    name: r.originalName,
    jobId: "",
    cleanStatus: r.status === "done" ? "done" : "queued",
    activeStage: null,
    sortOrder: r.sortOrder,
    duplicateOfId: r.duplicateOfId,
    ignoredAt: r.ignoredAt?.toISOString() ?? null,
    rescanRequestedAt: r.rescanRequestedAt?.toISOString() ?? null,
    pageApprovedAt: r.pageApprovedAt?.toISOString() ?? null,
    pageCategory: r.pageCategory,
    assignedInstrument: (r.assignedInstrument as AssignedInstrument | null) ?? null,
  }))
  const voicePages = voices?.sections.flatMap((s) => s.rows.flatMap((r) => r.pages)) ?? []
  const first = pagesToReview(orderSetPages(flattenDuplicateChains(pages), voicePages)).slice(0, PAGES_AHEAD)
  return Promise.all(
    first.map(async ({ id }) => {
      const row = rows.find((r) => r.id === id)
      const updatedAt = row?.updatedAt?.getTime() ?? null
      return { id, updatedAt, images: row ? await pageImageLinks(row, updatedAt) : undefined }
    }),
  )
}
