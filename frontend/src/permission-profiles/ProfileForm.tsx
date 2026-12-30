import { useState } from "react";
import { accessLevels, type Area } from "../common/access";
import { Button } from "../common/Button";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";
import { AreaLevels, type Levels } from "./AreaLevels";
import "./permission-profiles.css";

type ProfileFormProps = { areas: Area[]; onBack: () => void };

export function ProfileForm({ areas, onBack }: ProfileFormProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  // A screen not chosen yet is denied (PERM-18).
  const [levels, setLevels] = useState<Levels>({});

  return (
    <>
      <PageTitle>Novo perfil</PageTitle>
      <p className="lead">
        Dê um nome ao perfil e escolha o nível de acesso de cada tela.
      </p>
      <form className="profile-form stack">
        <section className="card stack">
          <h2 className="section-title">Dados do perfil</h2>
          <TextField
            label="Nome do perfil"
            placeholder="Ex.: Vendedor, Financeiro"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <TextField
            label="Descrição (opcional)"
            placeholder="Para quem é este perfil"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </section>
        <section className="card stack">
          <h2 className="section-title">Níveis de acesso</h2>
          <p className="section-hint">
            Para cada tela abaixo, escolha um destes níveis. Telas novas começam
            como Negado.
          </p>
          <dl className="level-guide">
            {accessLevels.map((level) => (
              <div key={level.id}>
                <dt>{level.label}</dt>
                <dd>{level.description}</dd>
              </div>
            ))}
          </dl>
          {areas.map((area) => (
            <AreaLevels
              key={area.id}
              area={area}
              levels={levels}
              onChange={(changed) =>
                setLevels((current) => ({ ...current, ...changed }))
              }
            />
          ))}
        </section>
        <div className="actions">
          <Button type="button" variant="secondary" onClick={onBack}>
            Cancelar
          </Button>
        </div>
      </form>
    </>
  );
}
