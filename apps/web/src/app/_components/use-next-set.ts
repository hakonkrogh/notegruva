"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types"
import { largePageSources } from "@/lib/file-image"
import { NOTE_SET_SORT_STORAGE_KEY, parseNoteSetSortKey, type NoteSetSortKey } from "@/lib/note-set-ranking"
import { nextSetUrl, reviewHref, withLeft, type NextSet } from "./next-set-model"

/** The set to review after this one (docs/use-cases.md, *From set to set*). */
export interface NextSetOffer {
  /** Undefined until the server has said; null when no set is left. */
  next: NextSet | null | undefined
  /** The member asked to go, and the set is not on screen yet. */
  busy: boolean
  /** The question got no answer. `go` asks again. */
  failed: boolean
  /** Ask, and load the set and its first pages behind the page on screen. Once. */
  prepare: () => void
  /** The answer may be another one now: pages were moved to or from other sets. */
  renew: () => void
  /**
   * Go there, or to the list when no set is left. `replace` from the lightbox:
   * its own step in the history goes away, so back lands on the set left.
   */
  go: (how: "push" | "replace") => void
}

/** Null where there is no set to go on from (the staging area, Storybook). */
export const NextSetContext = createContext<NextSetOffer | null>(null)

export function useNextSet(): NextSetOffer | null {
  return useContext(NextSetContext)
}

/** Sets left in this tab, the last one left last. A reload starts over. */
let left: readonly string[] = []

function homeSort(): NoteSetSortKey {
  try {
    return parseNoteSetSortKey(window.localStorage.getItem(NOTE_SET_SORT_STORAGE_KEY))
  } catch {
    // Storage blocked: the list shows the default order too.
    return parseNoteSetSortKey(null)
  }
}

async function askNextSet(after: string): Promise<NextSet | null> {
  const res = await fetch(nextSetUrl({ after, left, sort: homeSort() }), { cache: "no-store" })
  if (!res.ok) throw new Error(`next set: ${res.status}`)
  const { next } = (await res.json()) as { next: NextSet | null }
  return next
}

/** Warm the images the way the lightbox asks for them, so they are cache hits. */
function loadAhead(set: NextSet): void {
  for (const page of set.pages) {
    const { src, srcSet, sizes } = largePageSources(page)
    const img = new Image()
    img.decoding = "async"
    // Before `src`, so the browser does not start on the fallback first.
    img.sizes = sizes
    img.srcset = srcSet
    img.src = src
  }
}

/** One question and what came of it. */
interface Lookup {
  answer: Promise<NextSet | null>
  /** Tells this visit to the set apart from the ones before (`reviewHref`). */
  visit: string
}

export function useNextSetOffer(
  noteSetId: string,
  /** Asks the member first while an upload would be cut off. */
  mayLeave: () => boolean,
): NextSetOffer {
  const router = useRouter()
  const [next, setNext] = useState<NextSet | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [going, setGoing] = useState(false)
  const [moving, startMoving] = useTransition()
  const lookup = useRef<Lookup | null>(null)
  /** Asked for ahead of time: `renew` then does that again. */
  const prepared = useRef(false)
  const onPage = useRef(false)
  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  const ask = useCallback((): Lookup => {
    if (lookup.current) return lookup.current
    setFailed(false)
    const asked: Lookup = { answer: askNextSet(noteSetId), visit: Date.now().toString(36) }
    lookup.current = asked
    asked.answer.then(
      (set) => {
        if (lookup.current === asked) setNext(set)
      },
      () => {
        // `go` may ask again. `prepare` does not: it would go on asking.
        if (lookup.current !== asked) return
        lookup.current = null
        setFailed(true)
      },
    )
    return asked
  }, [noteSetId])

  const load = useCallback(() => {
    const asked = ask()
    asked.answer.then(
      (set) => {
        if (!set || !onPage.current || lookup.current !== asked) return
        // The whole page with its data: by default Next only fetches the shell
        // of a page that is drawn per request. An action that revalidates
        // throws every loaded page away, so it is asked for once more then.
        router.prefetch(reviewHref(set.id, asked.visit), {
          kind: PrefetchKind.FULL,
          onInvalidate: () => {
            if (onPage.current && lookup.current === asked) renewRef.current()
          },
        })
        loadAhead(set)
      },
      () => {},
    )
  }, [ask, router])

  const prepare = useCallback(() => {
    if (prepared.current) return
    prepared.current = true
    load()
  }, [load])

  const renew = useCallback(() => {
    lookup.current = null
    if (prepared.current) load()
  }, [load])
  const renewRef = useRef(renew)
  renewRef.current = renew

  const go = useCallback(
    (how: "push" | "replace") => {
      if (!mayLeave()) return
      setGoing(true)
      const { answer, visit } = ask()
      answer
        .then((set) =>
          startMoving(() => {
            // The page is left: nothing is loaded for it any more.
            onPage.current = false
            if (set) left = withLeft(left, noteSetId)
            router[how](set ? reviewHref(set.id, visit) : "/notesett")
          }),
        )
        // Said by `failed`.
        .catch(() => {})
        .finally(() => setGoing(false))
    },
    [ask, mayLeave, noteSetId, router],
  )

  const busy = going || moving
  return useMemo(
    () => ({ next, busy, failed, prepare, renew, go }),
    [next, busy, failed, prepare, renew, go],
  )
}
