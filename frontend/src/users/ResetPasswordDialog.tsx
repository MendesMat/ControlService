import { type FormEvent, useEffect, useId, useRef } from "react";
import { Button } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { Notice } from "../common/Notice";
import { TextField } from "../common/TextField";
import type { PasswordReset } from "./usePasswordReset";

type ResetPasswordDialogProps = {
  name: string;
  reset: PasswordReset;
};

/** USR-54: asks for the temporary password of the person. */
export function ResetPasswordDialog({ name, reset }: ResetPasswordDialogProps) {
  const textId = useId();
  const password = useRef<HTMLInputElement>(null);

  // CNV-18: the field to fix takes the focus.
  useEffect(() => {
    if (reset.fieldError) password.current!.focus();
  }, [reset.fieldError]);

  function submit(event: FormEvent) {
    event.preventDefault();
    reset.send();
  }

  return (
    <Dialog
      title="Redefinir senha"
      describedBy={textId}
      initialFocus={password}
      onClose={reset.close}
    >
      <p id={textId}>
        {reset.isOwn
          ? "A sua senha atual vai deixar de funcionar, e você vai precisar entrar de novo. As alterações não salvas, em qualquer aba, serão perdidas."
          : `A senha atual de ${name} vai deixar de funcionar.`}
      </p>
      <form className="stack" onSubmit={submit}>
        <TextField
          label="Senha temporária"
          hint={
            reset.isOwn
              ? "Pelo menos 8 caracteres. Você vai criar uma senha nova ao entrar."
              : "Pelo menos 8 caracteres. Anote e passe para a pessoa: ela vai criar a própria senha ao entrar."
          }
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          ref={password}
          value={reset.password}
          error={reset.fieldError}
          onChange={(event) => reset.type(event.target.value)}
        />
        {reset.failure && <Notice tone="error" message={reset.failure} />}
        <div className="actions">
          <Button
            type="button"
            variant="secondary"
            busy={reset.isSending}
            onClick={reset.close}
          >
            Cancelar
          </Button>
          <Button type="submit" busy={reset.isSending}>
            Redefinir senha
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
