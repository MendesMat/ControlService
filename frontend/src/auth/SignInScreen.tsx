import { type FormEvent, useRef, useState } from "react";
import { Button } from "../common/Button";
import { errorMessage } from "../common/errorMessage";
import { Notice, type NoticeProps } from "../common/Notice";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";
import { signIn } from "./authApi";
import "./SignInScreen.css";

type FieldErrors = { login?: string; password?: string };

function findBlankFields(login: string, password: string): FieldErrors {
  return {
    login: login ? undefined : "Informe o login.",
    password: password ? undefined : "Informe a senha.",
  };
}

type SignInScreenProps = {
  farewell: string;
  onSignIn: (accessToken: string) => void;
};

export function SignInScreen({ farewell, onSignIn }: SignInScreenProps) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");

  const [notice, setNotice] = useState<NoticeProps | null>(
    farewell ? { tone: "info", message: farewell } : null,
  );

  const [errors, setErrors] = useState<FieldErrors>({});

  const [isSending, setIsSending] = useState(false);
  const loginField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmedLogin = login.trim();
    const found = findBlankFields(trimmedLogin, password);
    setErrors(found);
    setNotice(null);
    if (found.login) return loginField.current?.focus();
    if (found.password) return passwordField.current?.focus();

    setIsSending(true);
    try {
      const session = await signIn(trimmedLogin, password);
      onSignIn(session.accessToken);
    } catch (error) {
      setNotice({ tone: "error", message: errorMessage(error) });
      setIsSending(false);
    }
  }

  return (
    <main className="page sign-in">
      <section className="card">
        <PageTitle>Entrar</PageTitle>
        <p className="sign-in-lead">Use o seu login e a sua senha.</p>
        {notice && <Notice {...notice} />}
        <form className="stack" onSubmit={submit}>
          <TextField
            label="Login"
            type="text"
            autoComplete="username"
            autoCapitalize="off"
            ref={loginField}
            value={login}
            error={errors.login}
            onChange={(event) => {
              setLogin(event.target.value);
              if (event.target.value.trim())
                setErrors((current) => ({ ...current, login: undefined }));
            }}
          />
          <TextField
            label="Senha"
            type="password"
            autoComplete="current-password"
            ref={passwordField}
            value={password}
            error={errors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (event.target.value)
                setErrors((current) => ({ ...current, password: undefined }));
            }}
          />
          <Button type="submit" busy={isSending}>
            Entrar
          </Button>
        </form>
      </section>
      <aside className="demo-notice" aria-label="Sobre esta demonstração">
        <strong>Ambiente de demonstração.</strong> Entre com o login{" "}
        <code>admin</code> e a senha <code>admin123</code>. Qualquer visitante
        usa esta conta: não cadastre dados reais.
      </aside>
    </main>
  );
}
