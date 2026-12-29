import { type FormEvent, useRef, useState } from "react";
import { ApiError } from "../common/ApiError";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";
import { TopBar } from "../common/TopBar";
import type { Session } from "../common/session";
import { changePassword } from "./authApi";
import { SignOutButton } from "./SignOutButton";

type FieldErrors = { password?: string; passwordConfirmation?: string };

type NewPasswordScreenProps = {
  onPasswordChanged: (session: Session) => void;
  onSignOut: () => void;
};

function isRefusedFields(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "validation_failed";
}

export function NewPasswordScreen({
  onPasswordChanged,
  onSignOut,
}: NewPasswordScreenProps) {
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [failure, setFailure] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSending, setIsSending] = useState(false);
  const passwordField = useRef<HTMLInputElement>(null);
  const confirmationField = useRef<HTMLInputElement>(null);

  /** Only two fields, so the person goes to the first one with an error, without a summary. */
  function showFieldErrors(found: FieldErrors) {
    setErrors(found);
    const first = found.password ? passwordField : confirmationField;
    first.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailure("");
    setIsSending(true);
    try {
      onPasswordChanged(await changePassword(password, passwordConfirmation));
    } catch (error) {
      setIsSending(false);
      if (isRefusedFields(error)) showFieldErrors(error.details.fields!);
      else setFailure(errorMessage(error));
    }
  }

  return (
    <>
      <TopBar>
        <SignOutButton onSignedOut={onSignOut} onFailure={setFailure} />
      </TopBar>
      <main className="page access">
        <section className="card">
          <PageTitle>Crie uma senha nova</PageTitle>
          <p className="lead">
            Por segurança, a senha temporária precisa ser trocada antes de
            continuar.
          </p>
          {failure && <Notice tone="error" message={failure} />}
          <form className="stack" onSubmit={submit}>
            <TextField
              label="Senha nova"
              type="password"
              autoComplete="new-password"
              hint="Pelo menos 8 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar."
              ref={passwordField}
              value={password}
              error={errors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors({});
              }}
            />
            <TextField
              label="Digite a senha de novo"
              type="password"
              autoComplete="new-password"
              ref={confirmationField}
              value={passwordConfirmation}
              error={errors.passwordConfirmation}
              onChange={(event) => {
                setPasswordConfirmation(event.target.value);
                setErrors((current) => ({
                  ...current,
                  passwordConfirmation: undefined,
                }));
              }}
            />
            <Button type="submit" busy={isSending}>
              Salvar senha e continuar
            </Button>
          </form>
        </section>
      </main>
    </>
  );
}
