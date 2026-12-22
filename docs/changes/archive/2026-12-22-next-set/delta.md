# Delta: next-set

## docs/use-cases.md

### Changed: *Page review*, the last verdict

Was:

> When the verdict was the last one missing, a green pill in the top left corner says "Alle sider er vurdert" for a couple of seconds.

Becomes:

> When the verdict was the last one missing, a green pill in the top left corner says "Alle sider er vurdert" and offers **Neste notesett**, with that set's title (see *From set to set*). The cover and the overview need no verdict, as for the set's status.

### Changed: *Page review*, the strip along the top edge

Was:

> A thin strip along the top edge of the page view shows how far the review has come:

Becomes:

> A thin strip along the top edge of the page view shows how far the review has come, the cover and the overview left out:

### Added: *From set to set*, under *Page review*, after the paragraph on phones and tablets

**From set to set.** A reviewer can go through the whole stack without going back to the list. When every page of a set has a verdict, **Neste notesett** in the page view, or **→** or **D** on the last page, opens the next set in the page view, on its first page with no verdict. In a set that was reviewed earlier the first **→** on the last page shows the offer, and the second goes. The next set is the first one in the home page's list, in the order the member picked there, that has pages with no verdict. Sets in *Trenger tilsyn*, sets being processed, sets that failed and sets on their way to the archive are skipped, and a set the reviewer left in this tab comes back only after all the others. The set's page has the same button in its header, for a set the reviewer wants to leave for later. The next set is loaded in the background while the last pages are reviewed, so it opens at once. Back in the browser goes to the set before. When no set is left, the pill says "Ingen flere sett å gå gjennom" and leads to the list.

## docs/spec/note-set-status.md

### Changed: the rule for a page that waits for a verdict

Was:

> `reviewDone` whether no page is left without a verdict (a page still processing does not keep the review open; the lightbox then shows `ReviewDoneToast`, "Alle sider er vurdert"),

Becomes:

> `waitsForVerdict` whether a page is left without a verdict (not an older version, and not the cover or the overview, the same rule as `unreviewedPagesSql`; when no page waits, the lightbox shows `ReviewDoneToast`, "Alle sider er vurdert", and a page still processing does not hold it back),

### Changed: the version that stands for a page

Was:

> it is the version `reviewDone` is asked about.

Becomes:

> it is the version whose verdict counts.

### Added: after the paragraph that starts "The lightbox (`app/_components/lightbox.tsx`) shows one page at a time"

**The next set.** `GET /api/notesett/next?after=<id>&sort=<key>&left=<ids>` answers with the next set's id and title and the links to its first two pages with no verdict, or `null`. `lib/next-set.ts` picks it: the org's sets with `unreviewedPages > 0`, without staging sets, the ones in review, and the ones being processed, failed or held by the sync, ordered by `sortNoteSetIds` with the sort key the browser holds. `left` names the sets the reviewer has left in this tab. They come last, the first one left first, so **Neste notesett** never goes back and forth between two sets. It is a route and not a server action, since a tab's actions run one at a time and it would wait behind the saves.

The browser's side is `app/_components/use-next-set.ts`, one offer per set page, which every lightbox over the page reads from a context. The lightbox asks when at most three pages have no verdict, and not for a set that is only looked at. The offer then calls `router.prefetch` with `PrefetchKind.FULL` for `/notesett/<id>?vurder=<visit>` (by default Next loads only the shell of a dynamic page) and loads the two images with the same `srcset` as the lightbox. It asks again when Next throws the loaded page away (any `revalidatePath` does) and when pages were moved to another set. A question that failed is asked again only when the reviewer presses the button. `<visit>` is new each time: Next keeps a loaded page for five minutes per address, so a set that comes back soon would otherwise show its pages without the verdicts just given. The parameter opens the lightbox on the first page with no verdict and leaves the address at once (`useFirstPageToReview`). From the lightbox the move replaces the history entry the lightbox stacked, so back lands on the set before. The saves of the set that was left go on behind (*Fast requests on the web machine* in `processing-pipeline.md`).
