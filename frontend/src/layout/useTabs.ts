import { useLayoutEffect, useRef, useState } from "react";
import type { NoticeProps } from "../common/Notice";
import { type FormState, pathOf, type View } from "../common/screen";
import { readPlace } from "./place";
import type { Route } from "./routes";

/** One screen the person went through inside a tab. */
export type Entry = {
  view: View;
  /** The name of the open record, once the screen has read it. */
  recordName?: string;
  /** Where the screen was left, as `place.ts` counts it; without it, at the top (NAV-20). */
  place?: number;
};

export type Tab = {
  id: number;
  screenKey: string;
  /** The screens the person went through, ending in the one shown (NAV-05). */
  entries: Entry[];
  /** Without a form on the screen, there is nothing to tell. */
  formState?: FormState;
  /** Shows the mark of the tab; saving does not change it (NAV-07). */
  hasChanges?: boolean;
  /** Says that the record was saved, to whoever is seeing this tab (PERM-32). */
  savedNotice?: NoticeProps;
};

type Tabs = {
  open: Tab[];
  activeId: number | null;
  nextId: number;
  /** Set when the focus has to go somewhere that does not take it by itself. */
  focusRequest: { on: "tab" | "title" } | null;
  /** Why the last screen asked for did not open. */
  notice: NoticeProps | null;
};

const none: Tabs = {
  open: [],
  activeId: null,
  nextId: 1,
  focusRequest: null,
  notice: null,
};

const limit = 15;
const limitNotice = `Você já tem ${limit} abas abertas. Feche alguma que não esteja usando para abrir outra.`;
const unknownNotice =
  "Esta tela não existe. Confira o endereço ou escolha uma tela no menu.";

function refusal(message: string): NoticeProps {
  return { tone: "error", message };
}

/** Moving on takes the notices of what was being seen; those of the other tabs wait. */
function dismissed(tabs: Tabs): Tabs {
  const open = tabs.open.map((tab) =>
    tab.id === tabs.activeId ? { ...tab, savedNotice: undefined } : tab,
  );

  return { ...tabs, open, notice: null };
}

const list: View = { kind: "list" };

export const currentOf = ({ entries }: Tab) => entries[entries.length - 1];

/** Keeps where the page is on the screen being seen, which is about to be left (NAV-20). */
function keptPlace(tabs: Tabs, place?: number): Tabs {
  const open = tabs.open.map((tab) =>
    tab.id === tabs.activeId
      ? {
          ...tab,
          entries: [...tab.entries.slice(0, -1), { ...currentOf(tab), place }],
        }
      : tab,
  );

  return { ...tabs, open };
}

/**
 * The list is always the first screen of a history: going to it forgets what came after, and a
 * record opened directly leaves the history when the list replaces it (NAV-06).
 */
function visited(entries: Entry[], view: View): Entry[] {
  if (view.kind !== "list") return [...entries, { view }];

  const [first] = entries;
  return [first.view.kind === "list" ? first : { view }];
}

function opened(tabs: Tabs, screenKey: string, view: View = list): Tabs {
  // NAV-11
  if (tabs.open.length === limit) {
    return {
      ...dismissed(tabs),
      notice: refusal(limitNotice),
      focusRequest: { on: "tab" },
    };
  }

  const tab = { id: tabs.nextId, screenKey, entries: [{ view }] };

  return {
    open: [...dismissed(tabs).open, tab],
    activeId: tab.id,
    nextId: tab.id + 1,
    focusRequest: null,
    notice: null,
  };
}

/** An address goes to the tab that already shows its screen, or opens one (NAV-13). */
function followed(tabs: Tabs, route: Route): Tabs {
  if (route === "home") return tabs;
  if (route === "unknown") {
    return { ...dismissed(tabs), notice: refusal(unknownNotice) };
  }

  const showing = (tab: Tab) =>
    tab.screenKey === route.screenKey &&
    pathOf(currentOf(tab).view) === pathOf(route.view);
  if (tabs.open.some((tab) => tab.id === tabs.activeId && showing(tab))) {
    return tabs;
  }
  const already = tabs.open.find(showing);
  if (!already) return opened(tabs, route.screenKey, route.view);

  return {
    ...dismissed(tabs),
    activeId: already.id,
    focusRequest: { on: "title" },
  };
}

/** Closing the active tab goes to the one on its right or, without it, on its left (NAV-10). */
function closed(tabs: Tabs, id: number): Tabs {
  const position = tabs.open.findIndex((tab) => tab.id === id);
  const open = tabs.open.filter((tab) => tab.id !== id);
  const neighbor = open[position] ?? open[position - 1];
  const activeId =
    id === tabs.activeId ? (neighbor?.id ?? null) : tabs.activeId;

  return { ...tabs, open, activeId, focusRequest: { on: "tab" } };
}

/** The tabs of a page that opens at `route` (NAV-13). */
function openedAt(route: Route): Tabs {
  return followed(none, route);
}

/**
 * The tabs open inside the system; every choice of a screen opens one more (NAV-02).
 * `onChange` is called when the person opens, switches or closes a tab.
 */
export function useTabs(openingRoute: Route, onChange: () => void) {
  const [tabs, setTabs] = useState(() => openedAt(openingRoute));
  // A screen may finish saving after the person has gone to another tab, and the function it
  // was given is from before that.
  const latestActiveId = useRef(tabs.activeId);
  useLayoutEffect(() => {
    latestActiveId.current = tabs.activeId;
  }, [tabs.activeId]);

  /** Of the tab being seen, read while its screen is still on the page. */
  function placeSeen() {
    const id = latestActiveId.current;
    return id === null ? undefined : readPlace(id);
  }

  /** To be called before what is being seen changes, while it is still on the page. */
  function leave() {
    const place = placeSeen();
    setTabs((current) => keptPlace(current, place));
    onChange();
  }

  /** Returns the tab left active, for the address to go back to what it shows. */
  function follow(route: Route) {
    let next = followed(tabs, route);
    if (next.activeId !== tabs.activeId) {
      next = followed(keptPlace(tabs, placeSeen()), route);
      onChange();
    }
    setTabs(next);
    return next.open.find((tab) => tab.id === next.activeId);
  }

  function openTab(screenKey: string, view?: View) {
    leave();
    setTabs((current) => opened(current, screenKey, view));
  }

  const changed = (current: Tabs, id: number, change: Partial<Tab>) => ({
    ...current,
    open: current.open.map((tab) =>
      tab.id === id ? { ...tab, ...change } : tab,
    ),
  });

  function withEntries(
    current: Tabs,
    id: number,
    change: (entries: Entry[]) => Entry[],
  ) {
    const { entries } = current.open.find((tab) => tab.id === id)!;
    return changed(current, id, { entries: change(entries) });
  }

  /** Changes what a tab shows, inside the same screen (NAV-03). */
  function move(id: number, change: (entries: Entry[]) => Entry[]) {
    leave();
    setTabs((current) => ({
      ...withEntries(dismissed(current), id, change),
      focusRequest: { on: "title" },
    }));
  }

  function navigate(id: number, view: View) {
    move(id, (entries) => visited(entries, view));
  }

  /** To the screen seen before in the tab (NAV-05). */
  function goBack(id: number) {
    move(id, (entries) => {
      const before = entries.slice(0, -1);
      const shown = before[before.length - 1];
      // A record is read again, so it starts at the top; only the list returns to its place.
      if (shown.view.kind === "list") return before;
      return [...before.slice(0, -1), { ...shown, place: undefined }];
    });
  }

  /** Names the screen shown, even when the answer comes after the tab was closed. */
  function nameTab(id: number, recordName?: string) {
    setTabs((current) => {
      if (!current.open.some((tab) => tab.id === id)) return current;

      return withEntries(current, id, (entries) => [
        ...entries.slice(0, -1),
        { ...entries[entries.length - 1], recordName },
      ]);
    });
  }

  function reportFormState(id: number, formState: FormState) {
    setTabs((current) => {
      const before = current.open.find((tab) => tab.id === id)?.hasChanges;
      const hasChanges =
        formState === "saving" ? before : formState === "dirty";

      return changed(current, id, { formState, hasChanges });
    });
  }

  /** The tab that saved goes back to the list; the notices of the others stay (PERM-32). */
  function showSaved(id: number, message: string) {
    const isSeen = latestActiveId.current === id;
    if (isSeen) leave();
    setTabs((current) => {
      const saved = changed(isSeen ? dismissed(current) : current, id, {
        savedNotice: { tone: "info", message },
      });
      // The message is at the top, so the page goes there.
      const back = withEntries(saved, id, (entries) =>
        visited(entries, list).map((entry) => ({ ...entry, place: undefined })),
      );
      return isSeen ? { ...back, focusRequest: { on: "title" } } : back;
    });
  }

  function selectTab(id: number) {
    if (id !== tabs.activeId) leave();
    setTabs((current) => ({
      ...dismissed(current),
      activeId: id,
      focusRequest: null,
    }));
  }

  function closeTab(id: number) {
    leave();
    setTabs((current) => closed(dismissed(current), id));
  }

  return {
    follow,
    open: tabs.open,
    active: tabs.open.find((tab) => tab.id === tabs.activeId),
    focusRequest: tabs.focusRequest,
    notice: tabs.notice,
    openTab,
    navigate,
    goBack,
    nameTab,
    showSaved,
    reportFormState,
    selectTab,
    closeTab,
  };
}
