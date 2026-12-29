import { useState } from "react";

export type Tab = { id: number; screenKey: string };

type Tabs = {
  open: Tab[];
  activeId: number | null;
  nextId: number;
  /** Set when the focus has to go somewhere that does not take it by itself. */
  focusRequest: { on: "tab" } | null;
};

const none: Tabs = { open: [], activeId: null, nextId: 1, focusRequest: null };

function opened(tabs: Tabs, screenKey: string): Tabs {
  const tab = { id: tabs.nextId, screenKey };

  return {
    open: [...tabs.open, tab],
    activeId: tab.id,
    nextId: tab.id + 1,
    focusRequest: null,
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

/** The tabs open inside the system; every choice of a screen opens one more (NAV-02). */
export function useTabs() {
  const [tabs, setTabs] = useState(none);

  return {
    open: tabs.open,
    active: tabs.open.find((tab) => tab.id === tabs.activeId),
    focusRequest: tabs.focusRequest,
    openTab: (screenKey: string) =>
      setTabs((current) => opened(current, screenKey)),
    selectTab: (id: number) =>
      setTabs((current) => ({ ...current, activeId: id, focusRequest: null })),
    closeTab: (id: number) => setTabs((current) => closed(current, id)),
  };
}
