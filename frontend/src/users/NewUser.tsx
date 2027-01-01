import { useState } from "react";
import { canEdit } from "../common/access";
import { FormRefused } from "../common/FormRefused";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { RecordForm } from "./RecordForm";

/** The level counts when the form opens, as in the form of a profile (PERM-14, PERM-26). */
export function NewUser(props: ScreenProps) {
  const { level, onNavigate } = props;
  const [isAllowed] = useState(() => canEdit(level));

  if (!isAllowed) {
    return (
      <FormRefused
        title="Novo usuário"
        onBack={() => onNavigate({ kind: "list" })}
      />
    );
  }

  return (
    <>
      <PageTitle>Novo usuário</PageTitle>
      <p className="lead">
        Preencha os dados da pessoa e defina uma senha temporária para o
        primeiro acesso.
      </p>
      <RecordForm {...props} />
    </>
  );
}
