import { Button } from "../common/Button";
import { PageTitle } from "../common/PageTitle";

/** The address of the form reached by someone who cannot create profiles (PERM-11). */
export function ProfileFormRefused({ onBack }: { onBack: () => void }) {
  return (
    <>
      <PageTitle>Novo perfil</PageTitle>
      <p className="lead">
        Você não tem permissão para fazer isso. Se precisar, fale com o
        responsável pelo sistema.
      </p>
      <div className="actions">
        <Button type="button" variant="secondary" onClick={onBack}>
          Voltar para a lista
        </Button>
      </div>
    </>
  );
}
