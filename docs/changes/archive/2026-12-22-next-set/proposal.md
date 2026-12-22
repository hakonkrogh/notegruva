# From one set straight to the next

Status: done
Date: 2026-12-22

## Why

Inside a set the review flows: 2.9 seconds between two verdicts in the middle
case. Between two sets it stops. The reviewer closes the page view, goes back
to the list, finds the next set, waits for it to load and opens its first page.
From 12 Nov to 20 Dec that took 65 seconds in the middle case, and a quarter of
all review time. In December it was 90 seconds.

## What changes

- **When every page has a verdict, the page view offers the next set.** The
  green pill "Alle sider er vurdert" stays, with the button **Neste notesett**
  and the next set's title. **→** or **D** on the last page does the same.
- **The next set opens in the page view**, on its first page with no verdict.
- **It is ready before it is asked for.** When three pages or fewer are left,
  the next set's data and its first two pages are loaded in the background.
- **The set's page has the same button** in its header, so a set can be left
  without finishing it.
- **When no set is left**, the pill says "Ingen flere sett å gå gjennom" and
  the button goes to the list.

## Out of scope

- Approving a whole set in one key press. Sets have no approval of their own
  (2026-12-14), and that stays.
- Two people reviewing at once. Both may be offered the same set.

## Decisions

- **Enter** does not go to the next set (2026-12-22). Enter again takes an
  approval back, and one key can not do both.
- A verdict still never moves the page view by itself (2026-12-22). The
  reviewer sees it land and moves on by hand.
- Sets in *Trenger tilsyn*, sets being processed and sets being uploaded are
  skipped: there is nothing to review in them yet (2026-12-22). A set whose
  processing failed is skipped too (2026-12-22, found while building).
- The pill waits for the same pages as the set's status, so the cover and the
  overview need no verdict (2026-12-22, found while building). Before, the pill
  waited for them and the set could be *Klar til opplasting* with no pill. The
  strip along the top edge leaves them out too.
- On the last page of a set that was reviewed earlier, the first **→** shows the
  offer and the second goes (2026-12-22, found while building). So a look
  through a finished set does not end in another set by surprise.
- The next set follows the order of the home page's list, as the member has set
  it in that browser (owner, 2026-12-22, as recommended). The sets closest to
  an upload then come first. Always newest first was the other choice.

## Open questions

None.
