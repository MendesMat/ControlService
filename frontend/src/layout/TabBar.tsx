import { useEffect } from "react";
import { Icon } from "./Icon";
import type { Tab } from "./useTabs";

/** The ids that tie each tab to its content. */
export const tabElementId = (id: number) => `tab-${id}`;
export const panelElementId = (id: number) => `tabpanel-${id}`;

type TabBarProps = {
  tabs: (Tab & { name: string })[];
  activeId?: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
};

export function TabBar({ tabs, activeId, onSelect, onClose }: TabBarProps) {
  // On a narrow screen the bar scrolls, so the active tab is brought into view.
  useEffect(() => {
    if (activeId === undefined) return;
    document
      .getElementById(tabElementId(activeId))
      ?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  return (
    <div className="tabs" role="tablist" aria-label="Abas abertas">
      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        const label = `Fechar aba ${tab.name}`;

        return (
          <div className="tab" role="presentation" key={tab.id}>
            <button
              type="button"
              role="tab"
              id={tabElementId(tab.id)}
              className="tab-name"
              aria-selected={isActive}
              aria-controls={panelElementId(tab.id)}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onSelect(tab.id)}
            >
              {tab.name}
            </button>
            <button
              type="button"
              className="tab-close"
              aria-label={label}
              title={label}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onClose(tab.id)}
            >
              <Icon name="close" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
