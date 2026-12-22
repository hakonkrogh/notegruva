"use client"

import { NoteSpinner } from "@/app/_components/note-spinner"
import type { NextSetOffer } from "@/app/_components/use-next-set"

/**
 * "Neste notesett →" beside "← Notesett" on a set's page: on to the next set,
 * also with pages left in this one (docs/use-cases.md, *From set to set*).
 */
export function NextSetLink({
  offer,
}: {
  offer: Pick<NextSetOffer, "next" | "busy" | "failed" | "prepare" | "go">
}) {
  return (
    <button
      type="button"
      className="editorial-eyebrow next-set-link"
      disabled={offer.busy}
      title={offer.next?.title}
      // On its way to the button is time enough to begin.
      onPointerEnter={offer.prepare}
      onFocus={offer.prepare}
      onClick={() => offer.go("push")}
    >
      {offer.failed ? "Fant ikke neste. Prøv igjen" : "Neste notesett →"}
      {offer.busy && <NoteSpinner size={14} label="Åpner" />}
    </button>
  )
}
