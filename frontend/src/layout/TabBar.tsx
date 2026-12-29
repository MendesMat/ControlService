import type { Tab } from "./useTabs";

/** The ids that tie each tab to its content. */
export const tabElementId = (id: number) => `tab-${id}`;
export const panelElementId = (id: number) => `tabpanel-${id}`;

type TabBarProps = {
  tabs: (Tab & { name: string })[];
  activeId?: number;
  onSelect: (id: number) => void;
};

export function TabBar({ tabs, activeId, onSelect }: TabBarProps) {
  return (
    <div className="tabs" role="tablist" aria-label="Abas abertas">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={tabElementId(tab.id)}
          className="tab-name"
          aria-selected={tab.id === activeId}
          aria-controls={panelElementId(tab.id)}
          onClick={() => onSelect(tab.id)}
        >
          {tab.name}
        </button>
      ))}
    </div>
  );
}
