import { useState } from "react";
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

type StatusChangeOptions = {
  record: User | undefined;
  userId: string;
  isDirty: boolean;
  /** Sends what ends the form, with the message the operation answers. */
  send: (operation: () => Promise<string>) => void;
};

/** Deactivating or reactivating the open record, whichever fits its status. */
export function useStatusChange({
  record,
  userId,
  isDirty,
  send,
}: StatusChangeOptions) {
  const [isAsking, setIsAsking] = useState(false);
  // USR-19: nobody deactivates their own account.
  if (!record || record.id === userId) return null;

  const change = record.status === "active" ? deactivation : reactivation;
  const question = change.question(record.displayName, isDirty);

  function apply() {
    setIsAsking(false);
    send(async () => {
      const { displayName } = await change.send(record!.id, record!.version);
      return change.done(displayName);
    });
  }

  return {
    buttonLabel: change.buttonLabel,
    variant: change.variant,
    /** Set while the person is being asked. */
    question: isAsking ? question : null,
    choose: () => (question ? setIsAsking(true) : apply()),
    keep: () => setIsAsking(false),
    apply,
  };
}
