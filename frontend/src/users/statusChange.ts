import { deactivateUser, reactivateUser, type User } from "./usersApi";

type StatusChange = {
  buttonLabel: string;
  variant: "secondary" | "danger";
  send: (id: string, version: string) => Promise<{ displayName: string }>;
  done: (name: string) => string;
  /** What to ask before sending; without it, the change is sent at once. */
  question: (
    name: string,
    isDirty: boolean,
  ) => { title: string; text: string } | null;
};

const discarded = "As alterações não salvas neste cadastro serão descartadas.";

/** USR-16, USR-52. */
const deactivation: StatusChange = {
  buttonLabel: "Desativar usuário",
  variant: "danger",
  send: deactivateUser,
  done: (name) => `Acesso de ${name} desativado.`,
  question: (name, isDirty) => ({
    title: "Desativar este usuário?",
    text: [
      `${name} não vai mais conseguir entrar no sistema. Você pode reativar depois.`,
      ...(isDirty ? [discarded] : []),
    ].join(" "),
  }),
};

/** USR-18, USR-53: asks only when something typed would be lost. */
const reactivation: StatusChange = {
  buttonLabel: "Reativar usuário",
  variant: "secondary",
  send: reactivateUser,
  done: (name) =>
    `Acesso de ${name} reativado. A pessoa já pode entrar no sistema.`,
  question: (_, isDirty) =>
    isDirty ? { title: "Reativar este usuário?", text: discarded } : null,
};

export function statusChangeOf({ status }: User) {
  return status === "active" ? deactivation : reactivation;
}
