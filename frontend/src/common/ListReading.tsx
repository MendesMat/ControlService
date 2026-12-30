import { Button } from "./Button";
import { Notice } from "./Notice";

type ListReadingProps = {
  failure: string;
  hasList: boolean;
  onTryAgain: () => void;
};

/** What is said above a list that is being read, or that could not be. */
export function ListReading({
  failure,
  hasList,
  onTryAgain,
}: ListReadingProps) {
  if (!failure) {
    return hasList ? null : <p className="loading">Carregando…</p>;
  }

  return (
    <>
      <Notice tone="error" message={failure} />
      <div className="actions">
        <Button type="button" onClick={onTryAgain}>
          Tentar de novo
        </Button>
      </div>
    </>
  );
}
