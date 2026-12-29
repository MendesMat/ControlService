import { useState } from "react";
import { useMediaQuery } from "./useMediaQuery";

const storageKey = "control-service:sidebar-hidden";

/**
 * Whether the side menu shows (NAV-15). On a computer the person's choice is kept; on a narrow
 * screen the menu starts closed, opens over the content and closes when a screen is chosen.
 */
export function useSideMenu() {
  const isNarrow = useMediaQuery("(max-width: 900px)");
  const [isHidden, setIsHidden] = useState(
    () => localStorage.getItem(storageKey) === "true",
  );
  const [isOpenOnTop, setIsOpenOnTop] = useState(false);

  function toggle() {
    if (isNarrow) return setIsOpenOnTop(!isOpenOnTop);

    localStorage.setItem(storageKey, String(!isHidden));
    setIsHidden(!isHidden);
  }

  return {
    isVisible: isNarrow ? isOpenOnTop : !isHidden,
    toggle,
    closeOnTop: () => setIsOpenOnTop(false),
  };
}
