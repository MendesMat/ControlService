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
import type { Back, FormState, View } from "../common/screen";
import { TopBar } from "../common/TopBar";
import { allowedAreas } from "./allowedAreas";
import { HomePage } from "./HomePage";
import { Icon } from "../common/Icon";
import { initials } from "./initials";
import { Menu } from "./Menu";
import type { MenuData, OpenScreen } from "./menuApi";
import { readyScreens } from "./readyScreens";
import { ScreenDenied } from "./ScreenDenied";
import { ScreenPlaceholder } from "./ScreenPlaceholder";
import { goToPlace } from "./place";
import { readAddress, showAddress } from "./routes";
import { TabBar } from "./TabBar";
import { panelElementId, tabElementId } from "./tabIds";
import { ThemeButton } from "./ThemeButton";
import { useBrowserHistory } from "./useBrowserHistory";
import { useSideMenu } from "./useSideMenu";
import { currentOf, type Entry, useTabs } from "./useTabs";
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
            `#${panelElementId(activeId)} [data-shown] h1`,
          );
    // Where the page goes is decided below, and taking the focus must not undo it.
    target?.focus({ preventScroll: true });
  }, [tabs.focusRequest, activeId]);

  // NAV-20: each screen of each tab is shown at the place where it was left.
  const shownScreen =
    tabs.active &&
    `${tabs.active.id}/${tabs.active.entries.length}/${currentOf(tabs.active).view.kind}`;
  const restorePlace = useEffectEvent(() => {
    if (tabs.active) goToPlace(tabs.active.id, currentOf(tabs.active).place);
    else window.scrollTo(0, 0);
  });
  useLayoutEffect(() => restorePlace(), [shownScreen]);

  // A notice at the top of the content has to be seen (NAV-20).
  useLayoutEffect(() => {
    if (tabs.notice || failure) window.scrollTo(0, 0);
  }, [tabs.notice, failure]);

  const activeKey = tabs.active?.screenKey;
  const activeView = tabs.active && currentOf(tabs.active).view;
  useEffect(() => showAddress(activeKey, activeView), [activeKey, activeView]);

  const browserHistory = useBrowserHistory({
    // Only the active tab goes back, and no tab is switched or reopened (NAV-05).
    onBack: () => {
      if (tabs.active) goBack(tabs.active.id);
    },
    onReturn: () => showAddress(activeKey, activeView),
    onAddress: () => {
      const tab = tabs.follow(readAddress(location.hash, screens));
      showAddress(tab?.screenKey, tab && currentOf(tab).view);
    },
  });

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

  type OpenTab = (typeof openScreens)[number];

  function content(tab: OpenTab, { view }: Entry, isShown: boolean) {
    const { id, screenKey, screen, entries } = tab;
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
        userId={menu.person.id}
        screenKey={screenKey}
        level={levels.get(screenKey)!}
        isActive={isShown && id === tabs.active?.id}
        areas={menu.areas}
        view={view}
        back={isShown ? backOf(tab, entries[entries.length - 2]) : undefined}
        onNavigate={(next) => navigate(id, next)}
        canOpen={(key) => allowedKeys.has(key)}
        onOpenTab={(next, key = screenKey) => tabs.openTab(key, next)}
        onTabNameChange={(name) => tabs.nameTab(id, name)}
        onSaved={(message) => {
          tabs.showSaved(id, message);
          onRecordSaved();
        }}
        onFormStateChange={(state) => tabs.reportFormState(id, state)}
      />
    );
  }

  /**
   * The screen shown and, behind it, the list it was opened from, which stays mounted so that
   * its search, filter and page are there on the way back (NAV-09).
   */
  function screensOf(tab: OpenTab) {
    const current = currentOf(tab);
    // Without access there is only the message, and nothing of the screen is kept (PERM-09).
    if (!allowedKeys.has(tab.screenKey)) {
      return <div data-shown>{content(tab, current, true)}</div>;
    }

    const [first] = tab.entries;
    const isOnList = current.view.kind === "list";

    return (
      <>
        {first.view.kind === "list" && (
          <div key="list" hidden={!isOnList} data-shown={isOnList || undefined}>
            {content(tab, first, isOnList)}
          </div>
        )}
        {!isOnList && (
          <div key={tab.entries.length} data-shown>
            {content(tab, current, true)}
          </div>
        )}
      </>
    );
  }

  function backOf(tab: OpenTab, previous?: Entry): Back | undefined {
    if (!previous) return undefined;

    return {
      destination: nameOf(tab, previous),
      busy: tab.formState === "saving",
      onBack: () => goBack(tab.id),
    };
  }

  const tabName = (tab: OpenTab) => nameOf(tab, currentOf(tab));

  /** The name of a tab while it shows one screen of its history. */
  function nameOf({ screenKey, screen }: OpenTab, { view, recordName }: Entry) {
    if (view.kind === "list") return screen.label;
    const { newTitle, recordTitle } = readyScreens[screenKey].records!;
    return view.kind === "new" ? newTitle : (recordName ?? recordTitle);
  }
  const asked = openScreens.find((tab) => tab.id === question?.tabId);

  /** What loses the changes of a tab is only done after the person agrees (NAV-07). */
  function discarding(tabId: number, discard: () => void) {
    const tab = openScreens.find((open) => open.id === tabId);
    if (tab?.formState === "dirty") return setQuestion({ tabId, discard });
    discard();
  }

  function goBack(id: number) {
    const tab = openScreens.find((open) => open.id === id)!;
    // The record may already be stored, so the screen stays while it saves (NAV-19).
    if (tab.formState === "saving" || tab.entries.length === 1) return;
    discarding(id, () => tabs.goBack(id));
  }

  /** Each screen gone into is also a step for the Back button of the browser (NAV-13). */
  function navigate(id: number, view: View) {
    discarding(id, () => {
      if (view.kind !== "list") browserHistory.addStep();
      tabs.navigate(id, view);
    });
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
                {screensOf(tab)}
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
