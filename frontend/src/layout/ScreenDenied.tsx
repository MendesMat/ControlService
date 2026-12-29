import { PageTitle } from "../common/PageTitle";

/** A screen reached by its address by someone without access to it (PERM-09). */
export function ScreenDenied({ label }: { label: string }) {
  return (
    <>
      <PageTitle>{label}</PageTitle>
      <p className="lead">
        Você não tem acesso a esta tela. Se precisar dela, fale com o
        responsável pelo sistema.
      </p>
    </>
  );
}
