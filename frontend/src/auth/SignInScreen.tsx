import { type FormEvent, useState } from "react";
import { TextField } from "../common/TextField";
import { signIn } from "./authApi";

export function SignInScreen({ onSignIn }: { onSignIn: (accessToken: string) => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const session = await signIn(login, password);
    onSignIn(session.accessToken);
  }

  return (
    <main>
      <h1>Entrar</h1>
      <p>Use o seu login e a sua senha.</p>
      <form onSubmit={submit}>
        <TextField
          label="Login"
          type="text"
          value={login}
          onChange={(event) => setLogin(event.target.value)}
        />
        <TextField
          label="Senha"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <button type="submit">Entrar</button>
      </form>
      <aside className="demo-notice" aria-label="Sobre esta demonstração">
        <strong>Ambiente de demonstração.</strong> Entre com o login <code>admin</code> e a senha{" "}
        <code>admin123</code>. Qualquer visitante usa esta conta: não cadastre dados reais.
      </aside>
    </main>
  );
}
