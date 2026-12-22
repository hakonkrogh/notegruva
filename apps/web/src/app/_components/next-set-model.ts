/**
 * "Neste notesett" in the browser (docs/use-cases.md, *From set to set*): the
 * addresses and the short memory of which sets were left. The server picks the
 * set (lib/next-set.ts).
 */
import type { PageImageLinks } from "@/lib/file-image"
import { parseNoteSetSortKey, type NoteSetSortKey } from "@/lib/note-set-ranking"

export interface NextSetPage {
  id: string
  updatedAt: number | null
  images?: PageImageLinks
}

export interface NextSet {
  id: string
  title: string
  /** The pages its lightbox opens on, to load ahead. */
  pages: NextSetPage[]
}

/** With this many pages left to judge, the next set is made ready. */
export const PREPARE_AT = 3

/** With it, a set's page opens its lightbox on the first page with no verdict. */
const REVIEW_PARAM = "vurder"

/**
 * `visit` is new for each visit. Next keeps a page it loaded ahead for five
 * minutes per address, and a verdict does not clear it (setPageVerdict), so a
 * set that comes back soon would show its pages without the verdicts just given.
 */
export function reviewHref(noteSetId: string, visit: string): string {
  return `/notesett/${noteSetId}?${REVIEW_PARAM}=${visit}`
}

export function startsReview(params: { has: (name: string) => boolean }): boolean {
  return params.has(REVIEW_PARAM)
}

/** The page's address without the parameter, so a reload does not open the lightbox again. */
export function withoutReviewParam(href: string): string {
  const url = new URL(href)
  url.searchParams.delete(REVIEW_PARAM)
  return url.pathname + url.search + url.hash
}

/** How many left sets the question carries. */
const LEFT_KEPT = 100

/** The sets left so far with `id` now left last: it is the last to come back. */
export function withLeft(left: readonly string[], id: string): string[] {
  return [...left.filter((other) => other !== id), id].slice(-LEFT_KEPT)
}

export function nextSetUrl(query: { after: string; left: readonly string[]; sort: NoteSetSortKey }): string {
  const params = new URLSearchParams({ after: query.after, sort: query.sort })
  if (query.left.length > 0) params.set("left", query.left.join(","))
  return `/api/notesett/next?${params.toString()}`
}

/** The other end of `nextSetUrl`. Null when it does not say which set is left. */
export function readNextSetUrl(params: URLSearchParams): { after: string; left: string[]; sort: NoteSetSortKey } | null {
  const after = params.get("after")
  if (!after) return null
  return {
    after,
    left: (params.get("left") ?? "").split(",").filter(Boolean).slice(-LEFT_KEPT),
    sort: parseNoteSetSortKey(params.get("sort")),
  }
}
