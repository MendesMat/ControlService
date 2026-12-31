import { Button } from "./Button";
import { PageTitle } from "./PageTitle";

type FormRefusedProps = { title: string; onBack: () => void };

/** The address of a form reached by someone who cannot fill it in (PERM-11, PERM-26). */
export function FormRefused({ title, onBack }: FormRefusedProps) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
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
