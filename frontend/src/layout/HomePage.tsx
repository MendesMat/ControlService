import { PageTitle } from "../common/PageTitle";

type HomePageProps = { displayName: string; hasScreens: boolean };

export function HomePage({ displayName, hasScreens }: HomePageProps) {
  const [firstName] = displayName.trim().split(/\s+/);

  return (
    <>
      <PageTitle>{`Olá, ${firstName}`}</PageTitle>
      <p className="lead">
        {hasScreens
          ? "Escolha uma tela no menu para começar."
          : "Você ainda não tem acesso a nenhuma tela. Fale com o responsável pelo sistema."}
      </p>
    </>
  );
}
