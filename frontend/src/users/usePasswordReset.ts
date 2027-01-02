import { useState } from "react";
import { resetUserPassword, type User } from "./usersApi";

/**
 * The reset of the password of an open record (USR-54). It lives in the form, not in the window,
 * so the answer still shows if the window is closed while it is sent.
 */
export function usePasswordReset(user: User | undefined) {
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [done, setDone] = useState("");

  function open() {
    setPassword("");
    setDone("");
    setIsOpen(true);
  }

  async function send() {
    setIsSending(true);
    await resetUserPassword(user!.id, password);
    setIsSending(false);
    setIsOpen(false);
    setDone(
      `Senha temporária de ${user!.displayName} definida. A pessoa vai criar a própria senha ao entrar.`,
    );
  }

  return {
    isOpen,
    open,
    close: () => setIsOpen(false),
    password,
    type: setPassword,
    send,
    isSending,
    done,
    clearDone: () => setDone(""),
  };
}

export type PasswordReset = ReturnType<typeof usePasswordReset>;
