import { middleButton } from "../common/middleButton";
import { addressOf, type ScreenProps } from "../common/screen";

const permissionsScreen = "gerenciamento/permissoes";

/**
 * Opens the profiles in one more tab with any kind of click, so what was typed stays (NAV-04);
 * only for those who can open that screen.
 */
export function PermissionsLink({
  canOpen,
  onOpenTab,
}: Pick<ScreenProps, "canOpen" | "onOpenTab">) {
  if (!canOpen(permissionsScreen)) return null;

  const view = { kind: "list" } as const;
  const open = () => onOpenTab(view, permissionsScreen);

  return (
    <p className="section-hint">
      Para criar ou mudar perfis, use a tela{" "}
      <a
        className="screen-link"
        href={addressOf(permissionsScreen, view)}
        onClick={(event) => {
          event.preventDefault();
          open();
        }}
        {...middleButton(open)}
      >
        Permissões
      </a>{" "}
      (abre em outra aba, sem perder o que você já preencheu).
    </p>
  );
}
