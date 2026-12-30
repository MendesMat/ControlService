import {
  type FormEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { type AccessLevel, accessLevels, type Area } from "../common/access";
import { isConflict, isRefusedFields } from "../common/ApiError";
import { Button } from "../common/Button";
import { ConflictDialog } from "../common/ConflictDialog";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
import type { FormState } from "../common/screen";
import { TextField } from "../common/TextField";
import { AreaLevels, type Levels } from "./AreaLevels";
import "./permission-profiles.css";
import type { ProfileData } from "./profilesApi";

type FieldErrors = { name?: string; levels?: string };

type ProfileFormProps = {
  areas: Area[];
  /** What the form opens with. */
  initial?: ProfileData;
  /** Stores what was typed; the answer has the stored name. */
  save: (data: ProfileData) => Promise<{ name: string }>;
  /** Only to be seen: nothing is changed nor saved (PERM-11). */
  readOnly?: boolean;
  /** Each one is offered only when given. */
  onDuplicate?: () => void;
  onDelete?: () => void;
  /** Discards what was typed and shows the current version of the record (CNV-14). */
  onReload?: () => void;
  onBack: () => void;
  onSaved: (message: string) => void;
  onStateChange: (state: FormState) => void;
};

const empty: ProfileData = { name: "", description: "", levels: [] };

const byScreen = ({ levels }: ProfileData): Levels =>
  Object.fromEntries(levels.map(({ screen, level }) => [screen, level]));

/** CNV-18 */
function summary(fields: number) {
  return fields === 1
    ? "Falta corrigir 1 campo. Ele está destacado abaixo."
    : `Falta corrigir ${fields} campos. Eles estão destacados abaixo.`;
}

export function ProfileForm({
  areas,
  initial = empty,
  save,
  readOnly = false,
  onDuplicate,
  onDelete,
  onReload,
  onBack,
  onSaved,
  onStateChange,
}: ProfileFormProps) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  // A screen not chosen yet is denied (PERM-18).
  const [levels, setLevels] = useState<Levels>(() => byScreen(initial));
  const [areaMessage, setAreaMessage] = useState({ areaId: "", text: "" });

  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState("");
  const [conflict, setConflict] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);
  const levelsTitle = useRef<HTMLHeadingElement>(null);

  function changeLevels(changed: Levels) {
    setLevels((current) => ({ ...current, ...changed }));
  }

  /** PERM-21: nothing is stored until the person saves. */
  function changeArea(area: Area, level: AccessLevel) {
    setErrors((current) => ({ ...current, levels: undefined }));
    changeLevels(
      Object.fromEntries(area.screens.map((screen) => [screen.key, level])),
    );
    const { label } = accessLevels.find(({ id }) => id === level)!;
    setAreaMessage({
      areaId: area.id,
      text: `Telas de ${area.label} marcadas como ${label}. Salve o perfil para confirmar.`,
    });
  }

  const fieldCount = Object.values(errors).filter(Boolean).length;

  // Compared with what the form had when it opened: going back to it is not a change.
  const before = byScreen(initial);
  const isDirty =
    name !== initial.name ||
    description !== initial.description ||
    areas
      .flatMap((area) => area.screens)
      .some(
        ({ key }) => (levels[key] ?? "negado") !== (before[key] ?? "negado"),
      );
  const editing: FormState = isDirty ? "dirty" : "clean";
  const state: FormState = isSaving ? "saving" : editing;
  const report = useEffectEvent(onStateChange);
  useEffect(() => report(state), [state]);
  // A form that leaves the screen has nothing left to lose.
  useEffect(() => () => report("clean"), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailure("");
    setIsSaving(true);
    try {
      const saved = await save({
        name,
        description,
        levels: areas
          .flatMap((area) => area.screens)
          .map(({ key }) => ({ screen: key, level: levels[key] ?? "negado" })),
      });
      onSaved(`Perfil ${saved.name} salvo.`);
    } catch (error) {
      setIsSaving(false);
      if (isConflict(error)) return setConflict(error.message);
      if (!isRefusedFields(error)) return setFailure(errorMessage(error));
      const found: FieldErrors = error.details.fields!;
      setErrors(found);
      (found.name ? nameField : levelsTitle).current?.focus();
    }
  }

  return (
    <>
      {fieldCount > 0 && <Notice tone="error" message={summary(fieldCount)} />}
      <form className="profile-form stack" onSubmit={submit}>
        <section className="card stack">
          <h2 className="section-title">Dados do perfil</h2>
          <TextField
            label="Nome do perfil"
            ref={nameField}
            error={errors.name}
            placeholder="Ex.: Vendedor, Financeiro"
            value={name}
            disabled={readOnly}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
          />
          <TextField
            label="Descrição (opcional)"
            placeholder="Para quem é este perfil"
            value={description}
            disabled={readOnly}
            onChange={(event) => setDescription(event.target.value)}
          />
        </section>
        <section className="card stack">
          <h2 className="section-title" ref={levelsTitle} tabIndex={-1}>
            Níveis de acesso
          </h2>
          {errors.levels && <p className="field-error">{errors.levels}</p>}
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
              readOnly={readOnly}
              onChange={(changed) => {
                changeLevels(changed);
                setAreaMessage({ areaId: "", text: "" });
                setErrors((current) => ({ ...current, levels: undefined }));
              }}
              message={
                areaMessage.areaId === area.id ? areaMessage.text : undefined
              }
              onChangeAll={(level) => changeArea(area, level)}
            />
          ))}
        </section>
        {failure && <Notice tone="error" message={failure} />}
        <div className="actions">
          {!readOnly && (
            <Button type="submit" busy={isSaving}>
              Salvar perfil
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            busy={isSaving}
            onClick={onBack}
          >
            {readOnly ? "Voltar para a lista" : "Cancelar"}
          </Button>
          {onDuplicate && (
            <Button
              type="button"
              variant="secondary"
              busy={isSaving}
              onClick={onDuplicate}
            >
              Duplicar perfil
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="danger"
              busy={isSaving}
              onClick={onDelete}
            >
              Excluir perfil
            </Button>
          )}
        </div>
      </form>
      {conflict && (
        <ConflictDialog
          message={conflict}
          onContinue={() => setConflict("")}
          onReload={() => onReload?.()}
        />
      )}
    </>
  );
}
