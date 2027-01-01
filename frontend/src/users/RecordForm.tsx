import { type FormEvent, useRef, useState } from "react";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { isRefusedFields } from "../common/ApiError";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
import { refusedSummary } from "../common/refusedFields";
import type { ScreenProps } from "../common/screen";
import { useFormState } from "../common/useFormState";
import { useList } from "../common/useList";
import { PermissionsLink } from "./PermissionsLink";
import { ProfileChoices } from "./ProfileChoices";
import { useLoginSuggestion } from "./useLoginSuggestion";
import {
  emptyUser,
  requestOf,
  screenOrder,
  type UserErrors,
  type UserField,
  valuesOf,
} from "./userForm";
import {
  AccessSection,
  type Bind,
  type BindMasked,
  ContactSection,
  EmergencySection,
  PersonalSection,
} from "./UserSections";
import { createUser, listProfiles, type User } from "./usersApi";
import "../common/form.css";
import "./users.css";

type UserFormProps = ScreenProps & {
  /** The stored record; without it, a new one is registered. */
  record?: User;
  /** Only to be seen: nothing is changed nor saved (USR-51). */
  readOnly?: boolean;
};

export function RecordForm({
  record,
  readOnly = false,
  isActive,
  canOpen,
  onOpenTab,
  onSaved,
  onNavigate,
  onFormStateChange,
}: UserFormProps) {
  // What the form opens with: changes are told apart from it.
  const [initial] = useState(() => ({
    values: record ? valuesOf(record) : emptyUser,
    profileIds: record?.profileIds ?? [],
  }));
  const [values, setValues] = useState(initial.values);
  const [chosen, setChosen] = useState(initial.profileIds);
  const [errors, setErrors] = useState<UserErrors>({});
  const [failure, setFailure] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const profiles = useList(listProfiles, isActive);
  // USR-47: a profile that no longer exists leaves the choice.
  const selected = profiles.list
    ? chosen.filter((id) => profiles.list!.some((profile) => profile.id === id))
    : chosen;
  const isDirty =
    selected.join() !== initial.profileIds.join() ||
    screenOrder.some((field) => values[field] !== initial.values[field]);
  useFormState({ isDirty, isBusy: isSaving }, onFormStateChange);
  const [isAskingAboutProfiles, setIsAskingAboutProfiles] = useState(false);

  function change(field: UserField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    // CNV-18: the message goes as soon as its field changes.
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  const typeLogin = useLoginSuggestion(values.fullName, (login) =>
    change("login", login),
  );

  const bind: Bind = (field) => ({
    name: field,
    // The data is someone else's, so the browser does not fill it in.
    autoComplete: "off",
    disabled: readOnly,
    error: errors[field],
    value: values[field],
    onChange: (event: { target: { value: string } }) =>
      change(field, event.target.value),
  });

  const bindMasked: BindMasked = (field) => ({
    ...bind(field),
    onChange: (value: string) => change(field, value),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    // USR-22: asked at each attempt.
    if (selected.length === 0) return setIsAskingAboutProfiles(true);
    register();
  }

  async function register() {
    setIsAskingAboutProfiles(false);
    setFailure("");
    setIsSaving(true);
    try {
      const saved = await createUser(requestOf(values, selected));
      onSaved(
        `Cadastro de ${saved.displayName} criado. Passe a senha temporária para a pessoa: ela vai criar a própria senha ao entrar.`,
      );
    } catch (error) {
      setIsSaving(false);
      if (!isRefusedFields(error)) return setFailure(errorMessage(error));
      showRefused(error.details.fields!);
    }
  }

  /** CNV-18: each message below its field, and the first of them, on screen, takes the focus. */
  function showRefused(found: UserErrors) {
    setErrors(found);
    const first = screenOrder.find((field) => found[field]);
    const input = form.current!.elements.namedItem(first!);
    (input as HTMLElement).focus();
  }

  const fieldCount = screenOrder.filter((field) => errors[field]).length;

  return (
    <>
      {fieldCount > 0 && (
        <Notice tone="error" message={refusedSummary(fieldCount)} />
      )}
      <form className="record-form stack" ref={form} onSubmit={submit}>
        <PersonalSection
          bind={bind}
          bindMasked={bindMasked}
          readOnly={readOnly}
        />
        <AccessSection
          bind={bind}
          onLoginTyped={typeLogin}
          account={record}
          readOnly={readOnly}
        />
        <ContactSection bind={bind} bindMasked={bindMasked} />
        <EmergencySection bind={bind} bindMasked={bindMasked} />
        <ProfileChoices
          reading={profiles}
          chosen={selected}
          onChange={setChosen}
          readOnly={readOnly}
        >
          {!readOnly && (
            <PermissionsLink canOpen={canOpen} onOpenTab={onOpenTab} />
          )}
        </ProfileChoices>
        {failure && <Notice tone="error" message={failure} />}
        <div className="actions">
          {!readOnly && (
            <Button type="submit" busy={isSaving}>
              {record ? "Salvar usuário" : "Cadastrar usuário"}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            busy={isSaving}
            onClick={() => onNavigate({ kind: "list" })}
          >
            {readOnly ? "Voltar para a lista" : "Cancelar"}
          </Button>
        </div>
      </form>
      {isActive && isAskingAboutProfiles && (
        <ConfirmDialog
          title="Salvar sem nenhum perfil?"
          keepLabel="Escolher um perfil"
          discardLabel="Salvar sem perfil"
          discardVariant="primary"
          onKeep={() => setIsAskingAboutProfiles(false)}
          onDiscard={register}
        >
          {values.displayName.trim() || "Esta pessoa"} vai conseguir entrar no
          sistema, mas não vai ver nenhuma tela até receber um perfil.
        </ConfirmDialog>
      )}
    </>
  );
}
