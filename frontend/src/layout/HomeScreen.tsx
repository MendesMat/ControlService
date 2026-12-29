import { useId, useState } from "react";
import { SignOutButton } from "../auth/SignOutButton";
import { Button } from "../common/Button";
import { Notice, type NoticeProps } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { TopBar } from "../common/TopBar";
import { allowedAreas } from "./allowedAreas";
import { HomePage } from "./HomePage";
import { Icon } from "./Icon";
import { initials } from "./initials";
import { Menu } from "./Menu";
import type { OpenScreen } from "./menuApi";
import { ScreenPlaceholder } from "./ScreenPlaceholder";
import { ThemeButton } from "./ThemeButton";
import { useMenuData } from "./useMenuData";
import { useSideMenu } from "./useSideMenu";
import "./layout.css";

type HomeScreenProps = {
  arrivalNotice?: NoticeProps;
  onSignOut: () => void;
};

export function HomeScreen({ arrivalNotice, onSignOut }: HomeScreenProps) {
  const [failure, setFailure] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);

  const [openScreen, setOpenScreen] = useState<OpenScreen | null>(null);
  const { menu, failure: loadFailure, tryAgain } = useMenuData();
  const sideMenu = useSideMenu();
  const menuId = useId();

  function showScreen(chosen: OpenScreen) {
    setOpenScreen(chosen);
    sideMenu.closeOnTop();
  }

  function startWaiting() {
    setFailure("");
    setIsWaiting(true);
  }

  function fail(message: string) {
    setIsWaiting(false);
    setFailure(message);
  }

  const signOutButton = (
    <SignOutButton
      busy={isWaiting}
      onStart={startWaiting}
      onSignedOut={onSignOut}
      onFailure={fail}
    />
  );

  if (!menu) {
    return (
      <main className="page">
        {failure && <Notice tone="error" message={failure} />}
        <PageTitle>Control Service</PageTitle>
        {loadFailure ? (
          <>
            <Notice tone="error" message={loadFailure} />
            <div className="actions">
              <Button type="button" onClick={tryAgain}>
                Tentar de novo
              </Button>
              {signOutButton}
            </div>
          </>
        ) : (
          <p>Carregando…</p>
        )}
      </main>
    );
  }

  const areas = allowedAreas(menu.areas, menu.person.levels);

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
        {signOutButton}
      </TopBar>
      <div className="system-body">
        <Menu
          id={menuId}
          hidden={!sideMenu.isVisible}
          areas={areas}
          currentKey={openScreen?.key}
          onOpen={showScreen}
        />
        <main className="page system-content">
          {arrivalNotice && <Notice {...arrivalNotice} />}
          {failure && <Notice tone="error" message={failure} />}
          {openScreen ? (
            <ScreenPlaceholder
              key={openScreen.key}
              label={openScreen.label}
              areaLabel={openScreen.areaLabel}
            />
          ) : (
            <HomePage
              displayName={menu.person.displayName}
              hasScreens={areas.length > 0}
            />
          )}
        </main>
      </div>
    </div>
  );
}
