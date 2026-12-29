import { type FormEvent, useState } from "react";
import { Button } from "../common/Button";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";
import { TopBar } from "../common/TopBar";
import type { Session } from "../common/session";
import { changePassword } from "./authApi";
import { SignOutButton } from "./SignOutButton";

type NewPasswordScreenProps = {
  onPasswordChanged: (session: Session) => void;
  onSignOut: () => void;
};

export function NewPasswordScreen({
  onPasswordChanged,
  onSignOut,
}: NewPasswordScreenProps) {
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [failure, setFailure] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    onPasswordChanged(await changePassword(password, passwordConfirmation));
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
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <TextField
              label="Digite a senha de novo"
              type="password"
              autoComplete="new-password"
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
            />
            <Button type="submit">Salvar senha e continuar</Button>
          </form>
        </section>
      </main>
    </>
  );
}
