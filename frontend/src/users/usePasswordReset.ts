import { useState } from "react";
import { isRefusedFields } from "../common/ApiError";
import { errorMessage } from "../common/errorMessage";
import { endSession } from "../common/session";
import { resetUserPassword, type User } from "./usersApi";

/**
 * The reset of the password of an open record (USR-54). It lives in the form, not in the window,
 * so the answer still shows if the window is closed while it is sent.
 */
export function usePasswordReset(user: User | undefined, userId: string) {
  /** AUTH-31: whoever resets the own password signs in again. */
  const isOwn = user?.id === userId;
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
    // Cleared so that the same refusal counts as a new one and moves the focus again.
    setFieldError("");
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
    if (isOwn) {
      return endSession(
        "Senha temporária definida. Entre com ela para criar a sua senha nova.",
      );
    }
    setIsOpen(false);
    setDone(
      `Senha temporária de ${user!.displayName} definida. A pessoa vai criar a própria senha ao entrar.`,
    );
  }

  function close() {
    setIsOpen(false);
    // The error was already read in the window. While sending there is none yet: the answer
    // still has to show above the buttons.
    if (isSending) return;
    setFieldError("");
    setFailure("");
  }

  function type(value: string) {
    setPassword(value);
    // CNV-18: the message goes as soon as its field changes.
    setFieldError("");
  }

  return {
    isOwn,
    isOpen,
    open,
    close,
    password,
    type,
    fieldError,
    failure,
    /** Why it failed, for when the window was closed before the answer. */
    unseenFailure: isOpen ? "" : fieldError || failure,
    send,
    isSending,
    done,
    clearOutcome: () => {
      setDone("");
      setFieldError("");
      setFailure("");
    },
  };
}

export type PasswordReset = ReturnType<typeof usePasswordReset>;
