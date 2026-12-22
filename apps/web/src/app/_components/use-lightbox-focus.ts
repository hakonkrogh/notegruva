"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { pagesToReview } from "./lightbox-strip-model";
import { startsReview, withoutReviewParam } from "./next-set-model";
import type { PageEntry } from "./types";

/**
 * Which page a lightbox is on, held by id. The list reorders under an open
 * lightbox (a verdict can change which version a page uses, a merge moves pages
 * to another voice), so a place in the list would land on another page. A page
 * that leaves the list hands over to whatever now sits at its place.
 */
export function useLightboxFocus(
  pages: readonly PageEntry[],
  /** The page it opens on by itself when the host first shows. */
  openOn: string | null = null,
) {
  const [pageId, setPageId] = useState<string | null>(openOn);
  const lastIndex = useRef(0);
  const found = pageId === null ? -1 : pages.findIndex((p) => p.id === pageId);
  if (found >= 0) lastIndex.current = found;
  const index = found >= 0 ? found : Math.max(0, Math.min(lastIndex.current, pages.length - 1));
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  return {
    isOpen: pageId !== null && pages.length > 0,
    index,
    open: setPageId,
    close: useCallback(() => setPageId(null), []),
    navigate: useCallback((i: number) => {
      const page = pagesRef.current[i];
      if (page) setPageId(page.id);
    }, []),
  };
}

/**
 * The page a set's lightbox opens on when the reviewer came from another set
 * with "Neste notesett" (`?vurder=…`): the first with no verdict. Null
 * otherwise, and when someone else has reviewed the set meanwhile.
 *
 * The parameter leaves the address at once, so a reload or the back button
 * shows the set's page. In a layout effect, since the lightbox copies the
 * address into its own step of the history when it opens (`useBackCloses`).
 */
export function useFirstPageToReview(ordered: readonly PageEntry[]): string | null {
  const params = useSearchParams();
  const [first] = useState(() =>
    startsReview(params) ? (pagesToReview(ordered)[0]?.id ?? null) : null,
  );
  useLayoutEffect(() => {
    if (startsReview(new URLSearchParams(window.location.search))) {
      window.history.replaceState(null, "", withoutReviewParam(window.location.href));
    }
  }, []);
  return first;
}
