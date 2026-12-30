import { useState } from "react";
import { Button } from "../common/Button";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";

export function ProfileForm({ onBack }: { onBack: () => void }) {
  const [name, setName] = useState("");

  return (
    <>
      <PageTitle>Novo perfil</PageTitle>
      <p className="lead">
        Dê um nome ao perfil e escolha o nível de acesso de cada tela.
      </p>
      <form className="profile-form stack">
        <TextField
          label="Nome do perfil"
          placeholder="Ex.: Vendedor, Financeiro"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="actions">
          <Button type="button" variant="secondary" onClick={onBack}>
            Cancelar
          </Button>
        </div>
      </form>
    </>
  );
}
