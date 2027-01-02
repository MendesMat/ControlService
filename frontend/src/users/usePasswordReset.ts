import { useState } from "react";
import { isRefusedFields } from "../common/ApiError";
import { errorMessage } from "../common/errorMessage";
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
  const [fieldError, setFieldError] = useState("");
  const [failure, setFailure] = useState("");

  function open() {
    setPassword("");
    setDone("");
    setFieldError("");
    setFailure("");
    setIsOpen(true);
  }

  async function send() {
    setFailure("");
    setIsSending(true);
    try {
      await resetUserPassword(user!.id, password);
    } catch (error) {
      if (!isRefusedFields(error)) return setFailure(errorMessage(error));
      return setFieldError(error.details.fields!.temporaryPassword!);
    } finally {
      setIsSending(false);
    }
    setIsOpen(false);
    setDone(
      `Senha temporária de ${user!.displayName} definida. A pessoa vai criar a própria senha ao entrar.`,
    );
  }

  function type(value: string) {
    setPassword(value);
    // CNV-18: the message goes as soon as its field changes.
    setFieldError("");
  }

  return {
    isOpen,
    open,
    close: () => setIsOpen(false),
    password,
    type,
    fieldError,
    failure,
    send,
    isSending,
    done,
    clearDone: () => setDone(""),
  };
}

export type PasswordReset = ReturnType<typeof usePasswordReset>;
