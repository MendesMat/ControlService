import { useState } from "react";

export type Tab = { id: number; screenKey: string };

type Tabs = { open: Tab[]; activeId: number | null; nextId: number };

/** The tabs open inside the system; every choice of a screen opens one more (NAV-02). */
export function useTabs() {
  const [tabs, setTabs] = useState<Tabs>({
    open: [],
    activeId: null,
    nextId: 1,
  });

  function openTab(screenKey: string) {
    setTabs(({ open, nextId }) => ({
      open: [...open, { id: nextId, screenKey }],
      activeId: nextId,
      nextId: nextId + 1,
    }));
  }

  function selectTab(id: number) {
    setTabs((current) => ({ ...current, activeId: id }));
  }

  return {
    selectTab,
    open: tabs.open,
    active: tabs.open.find((tab) => tab.id === tabs.activeId),
    openTab,
  };
}
