import { type FormEvent, useRef, useState } from "react";
import { Notice } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";
import { signIn } from "./authApi";

type FieldErrors = { login?: string; password?: string };

function findBlankFields(login: string, password: string): FieldErrors {
  return {
    login: login ? undefined : "Informe o login.",
    password: password ? undefined : "Informe a senha.",
  };
}

export function SignInScreen({ onSignIn }: { onSignIn: (accessToken: string) => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");

  const [refusal, setRefusal] = useState("");

  const [errors, setErrors] = useState<FieldErrors>({});

  const [isSending, setIsSending] = useState(false);
  const loginField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmedLogin = login.trim();
    const found = findBlankFields(trimmedLogin, password);
    setErrors(found);
    if (found.login) return loginField.current?.focus();
    if (found.password) return passwordField.current?.focus();

    setRefusal("");
    setIsSending(true);
    try {
      const session = await signIn(trimmedLogin, password);
      onSignIn(session.accessToken);
    } catch (error) {
      setRefusal((error as Error).message);
      setIsSending(false);
    }
  }

  return (
    <main>
      <PageTitle>Entrar</PageTitle>
      <p>Use o seu login e a sua senha.</p>
      {refusal && <Notice tone="error" message={refusal} />}
      <form onSubmit={submit}>
        <TextField
          label="Login"
          type="text"
          ref={loginField}
          value={login}
          error={errors.login}
          onChange={(event) => {
            setLogin(event.target.value);
            if (event.target.value.trim()) setErrors((current) => ({ ...current, login: undefined }));
          }}
        />
        <TextField
          label="Senha"
          type="password"
          ref={passwordField}
          value={password}
          error={errors.password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (event.target.value) setErrors((current) => ({ ...current, password: undefined }));
          }}
        />
        <button type="submit" disabled={isSending}>Entrar</button>
      </form>
      <aside className="demo-notice" aria-label="Sobre esta demonstração">
        <strong>Ambiente de demonstração.</strong> Entre com o login <code>admin</code> e a senha{" "}
        <code>admin123</code>. Qualquer visitante usa esta conta: não cadastre dados reais.
      </aside>
    </main>
  );
}
