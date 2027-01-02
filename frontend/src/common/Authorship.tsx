import { when } from "./when";

// CNV-11: who acted on an open record, and when.

type AuthorshipProps = {
  createdAt: string;
  createdByName: string;
  updatedAt: string;
  updatedByName: string;
};

export function Authorship({
  createdAt,
  createdByName,
  updatedAt,
  updatedByName,
}: AuthorshipProps) {
  return (
    <footer className="authorship">
      <p>{`Criado por ${createdByName} ${when(createdAt)}`}</p>
      <p>{`Última alteração por ${updatedByName} ${when(updatedAt)}`}</p>
    </footer>
  );
}
