/**
 * From one set straight to the next (docs/use-cases.md, *From set to set*),
 * with the real lightbox, offer and address handling. The server and Next's
 * router are played here: `/api/notesett/next` answers from `ORDER`, and
 * `router.replace`/`push` change the address and the set on screen, as Next
 * does. `next-set-check.mjs` drives it.
 */
import { useEffect, useMemo, useState } from "react";
import { getRouter, useSearchParams } from "@storybook/nextjs-vite/navigation.mock";
import { Lightbox } from "../../../../apps/web/src/app/_components/lightbox";
import { NextSetLink } from "../../../../apps/web/src/app/_components/next-set-link";
import { NextSetContext, useNextSetOffer } from "../../../../apps/web/src/app/_components/use-next-set";
import {
  useFirstPageToReview,
  useLightboxFocus,
} from "../../../../apps/web/src/app/_components/use-lightbox-focus";
import { orderSetPages } from "../../../../apps/web/src/app/_components/lightbox-strip-model";
import { withPageVerdict } from "../../../../apps/web/src/lib/page-verdict";
import type { PageEntry } from "../../../../apps/web/src/app/_components/types";

export default { title: "Next set" };

const TITLES: Record<string, string> = {
  loch: "Loch Lomond",
  goddess: "Goddess of Fire",
  long: "Selections from The Nightmare Before Christmas (arr. Michael Brown)",
};
const ORDER = ["loch", "goddess", "long"];

const pagesOf = (set: string): PageEntry[] =>
  ["cover", "flute", "horn", "tuba"].map((name, sortOrder) => {
    const page = {
      id: `${set}-${name}`,
      name,
      cleanStatus: "done",
      updatedAt: 1,
      sortOrder,
      ...(name === "cover"
        ? { pageCategory: "cover" }
        : { pageCategory: "instrument", assignedInstrument: { name, key: "C", voice: 1 } }),
    } as unknown as PageEntry;
    // Someone has begun on the second set.
    return set === "goddess" && name === "flute" ? withPageVerdict(page, "approved") : page;
  });

const mayLeave = () => true;

function SetPage({ id }: { id: string }) {
  const pages = useMemo(() => {
    const scans = pagesOf(id);
    return orderSetPages(scans, scans);
  }, [id]);
  const offer = useNextSetOffer(id, mayLeave);
  const lightbox = useLightboxFocus(pages, useFirstPageToReview(pages));
  return (
    <NextSetContext.Provider value={offer}>
      <NextSetLink offer={offer} />
      <h2 id="set">{TITLES[id]}</h2>
      {pages.map((page) => (
        <button key={page.id} type="button" id={page.id} onClick={() => lightbox.open(page.id)}>
          {page.name}
        </button>
      ))}
      {lightbox.isOpen && (
        <Lightbox
          pages={pages}
          index={lightbox.index}
          onClose={lightbox.close}
          onNavigate={lightbox.navigate}
          noteSetId={id}
        />
      )}
      <output id="on" style={{ position: "fixed", bottom: 0, left: 0, zIndex: 9999, opacity: 0 }}>
        {lightbox.isOpen ? pages[lightbox.index].id : "closed"}
      </output>
    </NextSetContext.Provider>
  );
}

const params = () => new URLSearchParams(window.location.search);
/** Which set the played address shows; the story's own parameters stay. */
const current = () => params().get("set") ?? "loch";

function App() {
  const [route, setRoute] = useState(current);
  useMemo(() => {
    useSearchParams.mockImplementation(() => params() as ReturnType<typeof useSearchParams>);
    const realFetch = window.fetch.bind(window);
    const log = { asked: [] as string[], prefetched: [] as string[] };
    Object.assign(window, { __nextSet: log });
    window.fetch = async (input, init) => {
      const url = String(input);
      if (!url.startsWith("/api/notesett/next")) return realFetch(input, init);
      const query = new URL(url, window.location.href).searchParams;
      log.asked.push(url);
      const { answerMs = 100, fail = false } =
        (window as { __nextServer?: { answerMs?: number; fail?: boolean } }).__nextServer ?? {};
      await new Promise((r) => setTimeout(r, answerMs));
      if (fail) return new Response("", { status: 503 });
      const left = (query.get("left") ?? "").split(",");
      const id = ORDER.find((s) => s !== query.get("after") && !left.includes(s));
      return Response.json({
        next: id ? { id, title: TITLES[id], pages: [{ id: `${id}-flute`, updatedAt: 1 }] } : null,
      });
    };
    const go = (how: "pushState" | "replaceState") => (href: string) => {
      const to = new URL(href, window.location.href);
      const here = new URL(window.location.href);
      const set = to.pathname.match(/^\/notesett\/(.+)$/)?.[1] ?? "list";
      here.searchParams.set("set", set);
      const visit = to.searchParams.get("vurder");
      if (visit) here.searchParams.set("vurder", visit);
      window.history[how](null, "", here);
      setTimeout(() => setRoute(set), 50);
    };
    getRouter().push.mockImplementation(go("pushState"));
    getRouter().replace.mockImplementation(go("replaceState"));
    getRouter().prefetch.mockImplementation((href: string) => void log.prefetched.push(href));
  }, []);
  useEffect(() => {
    const onPop = () => setRoute(current());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <div className="page-shell" style={{ padding: 24 }}>
      {route === "list" ? <h2 id="set">Notesett</h2> : <SetPage key={route} id={route} />}
    </div>
  );
}

export const FromSetToSet = () => <App />;
