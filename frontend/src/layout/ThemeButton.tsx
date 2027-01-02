import { useState } from "react";
import { Icon } from "../common/Icon";
import { chooseTheme, chosenTheme, type Theme } from "./theme";
import { useMediaQuery } from "./useMediaQuery";

export function ThemeButton() {
  const [chosen, setChosen] = useState(chosenTheme);
  const deviceIsDark = useMediaQuery("(prefers-color-scheme: dark)");
  const theme = chosen ?? (deviceIsDark ? "dark" : "light");

  const label =
    theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro";

  function change() {
    const other: Theme = theme === "dark" ? "light" : "dark";
    chooseTheme(other);
    setChosen(other);
  }

  return (
    <button
      type="button"
      className="button button-secondary icon-button"
      aria-label={label}
      title={label}
      onClick={change}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}
