import { useState } from "react";
import type { NoticeProps } from "../common/Notice";
import type { Route } from "./routes";

export type Tab = { id: number; screenKey: string; isNew: boolean };

type Tabs = {
  open: Tab[];
  activeId: number | null;
  nextId: number;
  /** Set when the focus has to go somewhere that does not take it by itself. */
  focusRequest: { on: "tab" | "title" } | null;
  /** What happened in the tabs, such as why the last screen asked for did not open. */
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

function opened(tabs: Tabs, screenKey: string, isNew = false): Tabs {
  // NAV-11
  if (tabs.open.length === limit) {
    return {
      ...tabs,
      notice: refusal(limitNotice),
      focusRequest: { on: "tab" },
    };
  }

  const tab = { id: tabs.nextId, screenKey, isNew };

  return {
    open: [...tabs.open, tab],
    activeId: tab.id,
    nextId: tab.id + 1,
    focusRequest: null,
    notice: null,
  };
}

/** An address goes to the tab that already shows its screen, or opens one (NAV-13). */
function followed(tabs: Tabs, route: Route): Tabs {
  if (route === "home") return tabs;
  if (route === "unknown") return { ...tabs, notice: refusal(unknownNotice) };

  const showing = (tab: Tab) =>
    tab.screenKey === route.screenKey && tab.isNew === route.isNew;
  if (tabs.open.some((tab) => tab.id === tabs.activeId && showing(tab))) {
    return tabs;
  }
  const already = tabs.open.find(showing);
  if (!already) return opened(tabs, route.screenKey, route.isNew);

  return {
    ...tabs,
    activeId: already.id,
    focusRequest: { on: "title" },
    notice: null,
  };
}

/** Closing the active tab goes to the one on its right or, without it, on its left (NAV-10). */
function closed(tabs: Tabs, id: number): Tabs {
  const position = tabs.open.findIndex((tab) => tab.id === id);
  const open = tabs.open.filter((tab) => tab.id !== id);
  const neighbor = open[position] ?? open[position - 1];
  const activeId =
    id === tabs.activeId ? (neighbor?.id ?? null) : tabs.activeId;

  return {
    ...tabs,
    open,
    activeId,
    focusRequest: { on: "tab" },
    notice: null,
  };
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

  /** Returns the screen of the tab left active, for the address to go back to it. */
  function follow(route: Route) {
    const next = followed(tabs, route);
    if (next.activeId !== tabs.activeId) onChange();
    setTabs(next);
    return next.open.find((tab) => tab.id === next.activeId)?.screenKey;
  }

  function openTab(screenKey: string) {
    onChange();
    setTabs((current) => opened(current, screenKey));
  }

  /** Changes what a tab shows, inside the same screen (NAV-03). */
  function navigate(
    id: number,
    isNew: boolean,
    notice: NoticeProps | null = null,
  ) {
    onChange();
    setTabs((current) => ({
      ...current,
      notice,
      open: current.open.map((tab) =>
        tab.id === id ? { ...tab, isNew } : tab,
      ),
    }));
  }

  function selectTab(id: number) {
    if (id !== tabs.activeId) onChange();
    setTabs((current) => ({
      ...current,
      activeId: id,
      focusRequest: null,
      notice: null,
    }));
  }

  function closeTab(id: number) {
    onChange();
    setTabs((current) => closed(current, id));
  }

  return {
    follow,
    open: tabs.open,
    active: tabs.open.find((tab) => tab.id === tabs.activeId),
    focusRequest: tabs.focusRequest,
    notice: tabs.notice,
    openTab,
    navigate,
    selectTab,
    closeTab,
  };
}
