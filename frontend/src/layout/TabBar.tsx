import { type KeyboardEvent, useLayoutEffect } from "react";
import { Icon } from "../common/Icon";
import { panelElementId, tabElementId } from "./tabIds";
import type { Tab } from "./useTabs";

type TabBarProps = {
  tabs: (Tab & { name: string })[];
  activeId?: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
};

export function TabBar({ tabs, activeId, onSelect, onClose }: TabBarProps) {
  // On a narrow screen the bar scrolls, so the active tab is brought into view. It happens
  // before the page is put back at the place of the tab, which it must not move.
  useLayoutEffect(() => {
    if (activeId === undefined) return;
    document
      .getElementById(tabElementId(activeId))
      ?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  /** With the focus on a tab, the keys move between the tabs (NAV-12). */
  function move(event: KeyboardEvent, position: number) {
    // With these keys held it is a shortcut of the browser, such as Alt and an arrow to go back.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Delete") return onClose(tabs[position].id);

    const targets: Record<string, number> = {
      ArrowRight: (position + 1) % tabs.length,
      ArrowLeft: (position - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;

    event.preventDefault();
    const { id } = tabs[target];
    document.getElementById(tabElementId(id))?.focus();
    onSelect(id);
  }

  return (
    <div className="tabs" role="tablist" aria-label="Abas abertas">
      {tabs.map((tab, position) => {
        const isActive = tab.id === activeId;
        const label = `Fechar aba ${tab.name}`;

        return (
          <div className="tab" role="presentation" key={tab.id}>
            <button
              type="button"
              role="tab"
              id={tabElementId(tab.id)}
              className="tab-name"
              title={tab.name}
              aria-selected={isActive}
              aria-controls={panelElementId(tab.id)}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onSelect(tab.id)}
              onKeyDown={(event) => move(event, position)}
            >
              <span className="tab-label">{tab.name}</span>
              {tab.hasChanges && (
                <>
                  <span className="tab-unsaved" aria-hidden="true" />{" "}
                  <span className="visually-hidden">(não salvo)</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="tab-close"
              aria-label={label}
              title={label}
              tabIndex={isActive ? 0 : -1}
              aria-disabled={tab.formState === "saving" || undefined}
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
