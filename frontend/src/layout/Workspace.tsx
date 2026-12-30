import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useState,
} from "react";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { Notice, type NoticeProps } from "../common/Notice";
import { type FormState, pathOf } from "../common/screen";
import { TopBar } from "../common/TopBar";
import { allowedAreas } from "./allowedAreas";
import { HomePage } from "./HomePage";
import { Icon } from "./Icon";
import { initials } from "./initials";
import { Menu } from "./Menu";
import type { MenuData, OpenScreen } from "./menuApi";
import { readyScreens } from "./readyScreens";
import { ScreenDenied } from "./ScreenDenied";
import { ScreenPlaceholder } from "./ScreenPlaceholder";
import { readAddress, showAddress } from "./routes";
import { TabBar } from "./TabBar";
import { panelElementId, tabElementId } from "./tabIds";
import { ThemeButton } from "./ThemeButton";
import { useSideMenu } from "./useSideMenu";
import { useTabs } from "./useTabs";
import "./layout.css";

type WorkspaceProps = {
  menu: MenuData;
  arrivalNotice?: NoticeProps;
  failure: string;
  /** Called when a tab is opened, switched or closed, for the notices above them to go. */
  onTabChange: () => void;
  /** Saving a record may change what the person can open (PERM-14). */
  onRecordSaved: () => void;
  /** The button asks before leaving, so it needs to know about the forms of the tabs. */
  renderSignOutButton: (forms: FormState) => ReactNode;
};

/** The system with the menu loaded: top bar, side menu, tabs and their screens. */
export function Workspace({
  menu,
  arrivalNotice,
  failure,
  onTabChange,
  onRecordSaved,
  renderSignOutButton,
}: WorkspaceProps) {
  const sideMenu = useSideMenu();
  const menuId = useId();
  const screens = new Map(
    menu.areas.flatMap((area) =>
      area.screens.map((screen) => [
        screen.key,
        { ...screen, areaLabel: area.label },
      ]),
    ),
  );
  const tabs = useTabs(readAddress(location.hash, screens), onTabChange);

  /** What the person is being asked about: a tab, and what discarding its changes does. */
  const [question, setQuestion] = useState<{
    tabId: number;
    discard: () => void;
  } | null>(null);

  const activeId = tabs.active?.id;
  useLayoutEffect(() => {
    if (!tabs.focusRequest || activeId === undefined) return;

    const target =
      tabs.focusRequest.on === "tab"
        ? document.getElementById(tabElementId(activeId))
        : document.querySelector<HTMLElement>(
            `#${panelElementId(activeId)} h1`,
          );
    target?.focus();
  }, [tabs.focusRequest, activeId]);

  const activeKey = tabs.active?.screenKey;
  const activeView = tabs.active?.view;
  useEffect(
    () => showAddress(activeKey, activeView),
    [activeKey, activeView],
  );

  const followAddress = useEffectEvent(() => {
    const tab = tabs.follow(readAddress(location.hash, screens));
    showAddress(tab?.screenKey, tab?.view);
  });
  useEffect(() => {
    const listen = () => followAddress();
    window.addEventListener("hashchange", listen);
    return () => window.removeEventListener("hashchange", listen);
  }, []);

  const isAnyForm = (state: FormState) =>
    tabs.open.some((tab) => tab.formState === state);
  const unsaved: FormState = isAnyForm("dirty") ? "dirty" : "clean";
  const forms: FormState = isAnyForm("saving") ? "saving" : unsaved;

  // NAV-08: the browser warns, with its own text, before closing or reloading the page.
  useEffect(() => {
    if (forms === "clean") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [forms]);

  const areas = allowedAreas(menu.areas, menu.person.levels);
  const levels = new Map(
    menu.person.levels.map(({ screen, level }) => [screen, level]),
  );
  const allowedKeys = new Set(
    areas.flatMap((area) => area.screens.map((screen) => screen.key)),
  );
  const openScreens = tabs.open.map((tab) => ({
    ...tab,
    screen: screens.get(tab.screenKey)!,
  }));

  function content({
    id,
    screenKey,
    screen,
    view,
  }: (typeof openScreens)[number]) {
    if (!allowedKeys.has(screenKey)) {
      return <ScreenDenied label={screen.label} />;
    }
    const Ready = readyScreens[screenKey];
    if (!Ready) {
      return (
        <ScreenPlaceholder label={screen.label} areaLabel={screen.areaLabel} />
      );
    }
    return (
      <Ready.Component
        // Going from a record to another starts its screen again.
        key={pathOf(view)}
        screenKey={screenKey}
        level={levels.get(screenKey)!}
        isActive={id === tabs.active?.id}
        areas={menu.areas}
        view={view}
        onNavigate={(next) => discarding(id, () => tabs.navigate(id, next))}
        onOpenTab={(next) => tabs.openTab(screenKey, next)}
        onTabNameChange={(name) => tabs.nameTab(id, name)}
        onSaved={(message) => {
          tabs.showSaved(id, message);
          onRecordSaved();
        }}
        onFormStateChange={(state) => tabs.reportFormState(id, state)}
      />
    );
  }

  function tabName({
    screenKey,
    screen,
    view,
    recordName,
  }: (typeof openScreens)[number]) {
    if (view.kind === "list") return screen.label;
    const { newTitle, recordTitle } = readyScreens[screenKey];
    return view.kind === "new" ? newTitle : (recordName ?? recordTitle);
  }
  const asked = openScreens.find((tab) => tab.id === question?.tabId);

  /** What loses the changes of a tab is only done after the person agrees (NAV-07). */
  function discarding(tabId: number, discard: () => void) {
    const tab = openScreens.find((open) => open.id === tabId);
    if (tab?.formState === "dirty") return setQuestion({ tabId, discard });
    discard();
  }

  function closeTab(id: number) {
    // The record may already be stored, so nothing is closed while it saves (NAV-19).
    if (
      openScreens.some((tab) => tab.id === id && tab.formState === "saving")
    ) {
      return;
    }
    discarding(id, () => tabs.closeTab(id));
  }

  function showScreen(chosen: OpenScreen) {
    tabs.openTab(chosen.key);
    sideMenu.closeOnTop();
  }

  return (
    <div className="system">
      <TopBar
        start={
          <Button
            type="button"
            variant="secondary"
            aria-controls={menuId}
            aria-expanded={sideMenu.isVisible}
            onClick={sideMenu.toggle}
          >
            <Icon name="menu" />
            Menu
          </Button>
        }
      >
        <ThemeButton />
        <span className="person">
          <span className="person-initials" aria-hidden="true">
            {initials(menu.person.displayName)}
          </span>
          <span className="person-name">{menu.person.displayName}</span>
        </span>
        {renderSignOutButton(forms)}
      </TopBar>
      <div className="system-body">
        <Menu
          id={menuId}
          hidden={!sideMenu.isVisible}
          areas={areas}
          currentKey={activeKey}
          onOpen={showScreen}
        />
        <div className="system-content">
          {openScreens.length > 0 && (
            <TabBar
              tabs={openScreens.map((tab) => ({
                ...tab,
                name: tabName(tab),
              }))}
              activeId={activeId}
              onSelect={tabs.selectTab}
              onClose={closeTab}
            />
          )}
          <main className="page">
            {arrivalNotice && <Notice {...arrivalNotice} />}
            {failure && <Notice tone="error" message={failure} />}
            {tabs.notice && <Notice {...tabs.notice} />}
            {tabs.active?.savedNotice && (
              <Notice {...tabs.active.savedNotice} />
            )}
            {openScreens.length === 0 && (
              <HomePage
                displayName={menu.person.displayName}
                hasScreens={areas.length > 0}
              />
            )}
            {openScreens.map((tab) => (
              <div
                key={tab.id}
                role="tabpanel"
                id={panelElementId(tab.id)}
                aria-labelledby={tabElementId(tab.id)}
                hidden={tab.id !== tabs.active?.id}
              >
                {content(tab)}
              </div>
            ))}
          </main>
          {question && asked && (
            <ConfirmDialog
              title="Descartar as alterações?"
              keepLabel="Continuar editando"
              discardLabel="Descartar alterações"
              onKeep={() => setQuestion(null)}
              onDiscard={() => {
                setQuestion(null);
                question.discard();
              }}
            >
              As alterações em “{tabName(asked)}” ainda não foram salvas e serão
              perdidas.
            </ConfirmDialog>
          )}
        </div>
      </div>
    </div>
  );
}
