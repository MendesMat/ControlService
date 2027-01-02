import { type FormEvent, useState } from "react";
import { Icon } from "../common/Icon";
import type { Area, CatalogScreen } from "../common/access";
import type { OpenScreen } from "./menuApi";
import { searchScreens } from "./searchScreens";

type MenuProps = {
  id: string;
  hidden: boolean;
  areas: Area[];
  currentKey?: string;
  onOpen: (screen: OpenScreen) => void;
};

export function Menu({ id, hidden, areas, currentKey, onOpen }: MenuProps) {
  const [openAreaId, setOpenAreaId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const isSearching = query.trim() !== "";
  const shown = isSearching ? searchScreens(areas, query) : areas;

  function open(area: Area, screen: CatalogScreen) {
    setOpenAreaId(area.id);
    onOpen({ ...screen, areaLabel: area.label });
  }

  function openFirstResult(event: FormEvent) {
    event.preventDefault();
    const [first] = shown;
    if (!isSearching || !first) return;

    setQuery("");
    open(first, first.screens[0]);
  }

  /** During a search every area shown is open, so a click asks to see that one. */
  function toggle(areaId: string) {
    setQuery("");
    setOpenAreaId(!isSearching && openAreaId === areaId ? null : areaId);
  }

  return (
    <nav className="menu" id={id} hidden={hidden} aria-label="Menu principal">
      {areas.length > 0 && (
        <form onSubmit={openFirstResult}>
          <input
            className="input"
            type="search"
            aria-label="Buscar tela"
            placeholder="Buscar tela…"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>
      )}
      {isSearching && shown.length === 0 && (
        <p className="menu-empty" role="status">
          Nenhuma tela encontrada para “{query.trim()}”. Confira a escrita ou
          apague a busca.
        </p>
      )}
      <ul className="menu-list">
        {shown.map((area) => {
          const isOpen = isSearching || area.id === openAreaId;

          return (
            <li key={area.id}>
              <button
                type="button"
                className="menu-area"
                aria-expanded={isOpen}
                onClick={() => toggle(area.id)}
              >
                <Icon name={area.id} />
                <span className="menu-area-name">{area.label}</span>
                <Icon name="chevron" />
              </button>
              {isOpen && (
                <ul className="menu-screens">
                  {area.screens.map((screen) => (
                    <li key={screen.key}>
                      <button
                        type="button"
                        className="menu-screen"
                        aria-current={
                          screen.key === currentKey ? "page" : undefined
                        }
                        onClick={() => open(area, screen)}
                      >
                        {screen.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
