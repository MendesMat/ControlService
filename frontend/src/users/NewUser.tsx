import { useState } from "react";
import { canEdit } from "../common/access";
import { FormRefused } from "../common/FormRefused";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { UserForm } from "./UserForm";

/** The level counts when the form opens, as in the form of a profile (PERM-14, PERM-26). */
export function NewUser(props: ScreenProps) {
  const { level, onNavigate, back } = props;
  const [isAllowed] = useState(() => canEdit(level));

  if (!isAllowed) {
    return (
      <FormRefused
        title="Novo usuário"
        back={back}
        onBack={() => onNavigate({ kind: "list" })}
      />
    );
  }

  return (
    <>
      <PageTitle back={back}>Novo usuário</PageTitle>
      <p className="lead">
        Preencha os dados da pessoa e defina uma senha temporária para o
        primeiro acesso.
      </p>
      <UserForm {...props} />
    </>
  );
}
