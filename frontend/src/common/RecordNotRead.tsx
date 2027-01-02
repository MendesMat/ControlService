import { isNotFound } from "./ApiError";
import { Button } from "./Button";
import { errorMessage } from "./errorMessage";
import { Notice } from "./Notice";

type RecordNotReadProps = {
  /** Without it, the record is still being read. */
  failure?: unknown;
  onReadAgain: () => void;
  onBack: () => void;
};

/** What shows in place of a record that has not arrived. */
export function RecordNotRead({
  failure,
  onReadAgain,
  onBack,
}: RecordNotReadProps) {
  if (failure === undefined) return <p className="loading">Carregando…</p>;

  return (
    <>
      <Notice tone="error" message={errorMessage(failure)} />
      <div className="actions">
        {!isNotFound(failure) && (
          <Button type="button" onClick={onReadAgain}>
            Tentar de novo
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onBack}>
          Voltar para a lista
        </Button>
      </div>
    </>
  );
}
