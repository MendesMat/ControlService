import { useLayoutEffect, useRef, useState } from "react";
import type { NoticeProps } from "../common/Notice";
import { type FormState, pathOf, type View } from "../common/screen";
import type { Route } from "./routes";

export type Tab = {
  id: number;
  screenKey: string;
  view: View;
  /** The name of the open record, once the screen has read it. */
  recordName?: string;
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

function opened(tabs: Tabs, screenKey: string, view: View = list): Tabs {
  // NAV-11
  if (tabs.open.length === limit) {
    return {
      ...dismissed(tabs),
      notice: refusal(limitNotice),
      focusRequest: { on: "tab" },
    };
  }

  const tab = { id: tabs.nextId, screenKey, view };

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
    pathOf(tab.view) === pathOf(route.view);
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

  /** Returns the tab left active, for the address to go back to what it shows. */
  function follow(route: Route) {
    const next = followed(tabs, route);
    if (next.activeId !== tabs.activeId) onChange();
    setTabs(next);
    return next.open.find((tab) => tab.id === next.activeId);
  }

  function openTab(screenKey: string, view?: View) {
    onChange();
    setTabs((current) => opened(current, screenKey, view));
  }

  const changed = (current: Tabs, id: number, change: Partial<Tab>) => ({
    ...current,
    open: current.open.map((tab) =>
      tab.id === id ? { ...tab, ...change } : tab,
    ),
  });

  /** Changes what a tab shows, inside the same screen (NAV-03). */
  function navigate(id: number, view: View) {
    onChange();
    setTabs((current) =>
      changed(dismissed(current), id, { view, recordName: undefined }),
    );
  }

  function nameTab(id: number, recordName?: string) {
    setTabs((current) => changed(current, id, { recordName }));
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
    if (isSeen) onChange();
    setTabs((current) =>
      changed(isSeen ? dismissed(current) : current, id, {
        view: list,
        recordName: undefined,
        savedNotice: { tone: "info", message },
      }),
    );
  }

  function selectTab(id: number) {
    if (id !== tabs.activeId) onChange();
    setTabs((current) => ({
      ...dismissed(current),
      activeId: id,
      focusRequest: null,
    }));
  }

  function closeTab(id: number) {
    onChange();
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
    nameTab,
    showSaved,
    reportFormState,
    selectTab,
    closeTab,
  };
}
