import { type FormEvent, useState } from "react";
import { type AccessLevel, accessLevels, type Area } from "../common/access";
import { Button } from "../common/Button";
import { PageTitle } from "../common/PageTitle";
import { TextField } from "../common/TextField";
import { AreaLevels, type Levels } from "./AreaLevels";
import "./permission-profiles.css";
import { createProfile } from "./profilesApi";

type ProfileFormProps = {
  areas: Area[];
  onBack: () => void;
  onSaved: (message: string) => void;
};

export function ProfileForm({ areas, onBack, onSaved }: ProfileFormProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  // A screen not chosen yet is denied (PERM-18).
  const [levels, setLevels] = useState<Levels>({});
  const [areaMessage, setAreaMessage] = useState({ areaId: "", text: "" });

  function changeLevels(changed: Levels) {
    setLevels((current) => ({ ...current, ...changed }));
  }

  /** PERM-21: nothing is stored until the person saves. */
  function changeArea(area: Area, level: AccessLevel) {
    changeLevels(
      Object.fromEntries(area.screens.map((screen) => [screen.key, level])),
    );
    const { label } = accessLevels.find(({ id }) => id === level)!;
    setAreaMessage({
      areaId: area.id,
      text: `Telas de ${area.label} marcadas como ${label}. Salve o perfil para confirmar.`,
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await createProfile({
      name,
      description,
      levels: areas
        .flatMap((area) => area.screens)
        .map(({ key }) => ({ screen: key, level: levels[key] ?? "negado" })),
    });
    onSaved(`Perfil ${saved.name} salvo.`);
  }

  return (
    <>
      <PageTitle>Novo perfil</PageTitle>
      <p className="lead">
        Dê um nome ao perfil e escolha o nível de acesso de cada tela.
      </p>
      <form className="profile-form stack" onSubmit={submit}>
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
              onChange={(changed) => {
                changeLevels(changed);
                setAreaMessage({ areaId: "", text: "" });
              }}
              message={
                areaMessage.areaId === area.id ? areaMessage.text : undefined
              }
              onChangeAll={(level) => changeArea(area, level)}
            />
          ))}
        </section>
        <div className="actions">
          <Button type="submit">Salvar perfil</Button>
          <Button type="button" variant="secondary" onClick={onBack}>
            Cancelar
          </Button>
        </div>
      </form>
    </>
  );
}
