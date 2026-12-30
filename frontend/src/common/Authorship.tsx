// CNV-11: who acted on an open record, and when, in Brasília time.

const timeZone = "America/Sao_Paulo";
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone });
const time = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone });

const when = (instant: string) => {
  const moment = new Date(instant);

  return `em ${date.format(moment)} às ${time.format(moment)}`;
};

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
