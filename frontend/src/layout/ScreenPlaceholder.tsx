import { PageTitle } from "../common/PageTitle";

/** What a screen that is not built yet shows (NAV-18). */
type ScreenPlaceholderProps = { label: string; areaLabel: string };

export function ScreenPlaceholder({
  label,
  areaLabel,
}: ScreenPlaceholderProps) {
  return (
    <>
      <PageTitle>{label}</PageTitle>
      <p className="lead">Área: {areaLabel}</p>
      <section className="card">
        <p>
          <strong>Tela em construção</strong>
        </p>
        <p>
          Esta tela ainda não tem conteúdo. Ela já está no lugar certo do menu e
          será preenchida nas próximas etapas.
        </p>
      </section>
    </>
  );
}
