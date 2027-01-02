import { type FormEvent, useRef, useState } from "react";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { ConflictDialog } from "../common/ConflictDialog";
import { isConflict, isRefusedFields } from "../common/ApiError";
import { errorMessage } from "../common/errorMessage";
import { Notice } from "../common/Notice";
import { refusedSummary } from "../common/refusedFields";
import type { ScreenProps } from "../common/screen";
import { useFormState } from "../common/useFormState";
import { useList } from "../common/useList";
import { PermissionsLink } from "./PermissionsLink";
import { ProfileChoices } from "./ProfileChoices";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { statusChangeOf } from "./statusChange";
import { useLoginSuggestion } from "./useLoginSuggestion";
import { usePasswordReset } from "./usePasswordReset";
import {
  emptyUser,
  requestOf,
  screenOrder,
  type UserErrors,
  type UserField,
  valuesOf,
} from "./userValues";
import {
  AccessSection,
  type Bind,
  type BindMasked,
  ContactSection,
  EmergencySection,
  PersonalSection,
} from "./UserSections";
import { createUser, listProfiles, updateUser, type User } from "./usersApi";
import "../common/form.css";
import "./users.css";

type UserFormProps = ScreenProps & {
  /** The stored record; without it, a new one is registered. */
  record?: User;
  /** Only to be seen: nothing is changed nor saved (USR-51). */
  readOnly?: boolean;
  /** Also offers what only the Manager does with the account (PERM-11). */
  canManage?: boolean;
  /** Discards what was typed and shows the current version of the record (CNV-14). */
  onReload?: () => void;
};

export function UserForm({
  record,
  readOnly = false,
  canManage = false,
  userId,
  onReload,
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
  const [conflict, setConflict] = useState("");
  const [isSendingRecord, setIsSendingRecord] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const profiles = useList(listProfiles, isActive);
  // USR-47: a profile that no longer exists leaves the choice.
  const stillThere = (ids: string[]) =>
    profiles.list
      ? ids.filter((id) => profiles.list!.some((profile) => profile.id === id))
      : ids;
  const selected = stillThere(chosen);
  const isDirty =
    !isSameChoice(selected, stillThere(initial.profileIds)) ||
    screenOrder.some((field) => values[field] !== initial.values[field]);
  const passwordReset = usePasswordReset(record, userId);
  // NAV-19: nothing else is accepted while an answer is awaited.
  const isSending = isSendingRecord || passwordReset.isSending;
  useFormState({ isDirty, isBusy: isSending }, onFormStateChange);
  const [isAskingAboutProfiles, setIsAskingAboutProfiles] = useState(false);
  const [isAskingAboutStatus, setIsAskingAboutStatus] = useState(false);

  function change(field: UserField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    // CNV-18: the message goes as soon as its field changes.
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  // USR-14: only a new record gets a suggested login.
  const typeLogin = useLoginSuggestion(record ? "" : values.fullName, (login) =>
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
    // USR-22: asked at each attempt. A deactivated person cannot sign in, so there is nothing
    // to ask about them.
    if (selected.length === 0 && record?.status !== "inactive") {
      return setIsAskingAboutProfiles(true);
    }
    save();
  }

  async function store() {
    const data = requestOf(values, selected);
    if (record) {
      const saved = await updateUser(record.id, data, record.version);
      return `Cadastro de ${saved.displayName} salvo.`;
    }

    const { temporaryPassword } = values;
    const saved = await createUser({ ...data, temporaryPassword });
    return `Cadastro de ${saved.displayName} criado. Passe a senha temporária para a pessoa: ela vai criar a própria senha ao entrar.`;
  }

  function save() {
    setIsAskingAboutProfiles(false);
    send(store);
  }

  // USR-19: nobody deactivates their own account.
  const statusChange =
    record && record.id !== userId ? statusChangeOf(record) : null;
  const statusQuestion = statusChange?.question(record!.displayName, isDirty);

  function chooseStatusChange() {
    if (statusChange!.question(record!.displayName, isDirty)) {
      return setIsAskingAboutStatus(true);
    }
    changeStatus();
  }

  function changeStatus() {
    setIsAskingAboutStatus(false);
    send(async () => {
      const { send: sendChange, done } = statusChange!;
      const { displayName } = await sendChange(record!.id, record!.version);
      return done(displayName);
    });
  }

  /** Sends what ends the form: on success, the tab goes back to the list with the message. */
  async function send(operation: () => Promise<string>) {
    setFailure("");
    passwordReset.clearOutcome();
    setIsSendingRecord(true);
    try {
      onSaved(await operation());
    } catch (error) {
      setIsSendingRecord(false);
      if (isConflict(error)) return setConflict(error.message);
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
        {passwordReset.unseenFailure && (
          <Notice tone="error" message={passwordReset.unseenFailure} />
        )}
        {passwordReset.done && (
          <Notice tone="info" message={passwordReset.done} />
        )}
        <div className="actions">
          {!readOnly && (
            <Button type="submit" busy={isSending}>
              {record ? "Salvar usuário" : "Cadastrar usuário"}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            busy={isSending}
            onClick={() => onNavigate({ kind: "list" })}
          >
            {readOnly ? "Voltar para a lista" : "Cancelar"}
          </Button>
          {canManage && record && (
            <>
              <Button
                type="button"
                variant="secondary"
                busy={isSending}
                onClick={passwordReset.open}
              >
                Redefinir senha
              </Button>
              {statusChange && (
                <Button
                  type="button"
                  variant={statusChange.variant}
                  busy={isSending}
                  onClick={chooseStatusChange}
                >
                  {statusChange.buttonLabel}
                </Button>
              )}
            </>
          )}
        </div>
      </form>
      {isActive && isAskingAboutProfiles && (
        <ConfirmDialog
          title="Salvar sem nenhum perfil?"
          keepLabel="Escolher um perfil"
          discardLabel="Salvar sem perfil"
          discardVariant="primary"
          onKeep={() => setIsAskingAboutProfiles(false)}
          onDiscard={save}
        >
          {values.displayName.trim() || "Esta pessoa"} vai conseguir entrar no
          sistema, mas não vai ver nenhuma tela até receber um perfil.
        </ConfirmDialog>
      )}
      {isActive && isAskingAboutStatus && statusQuestion && (
        <ConfirmDialog
          title={statusQuestion.title}
          keepLabel="Cancelar"
          discardLabel={statusChange!.buttonLabel}
          onKeep={() => setIsAskingAboutStatus(false)}
          onDiscard={changeStatus}
        >
          {statusQuestion.text}
        </ConfirmDialog>
      )}
      {isActive && passwordReset.isOpen && (
        <ResetPasswordDialog name={record!.displayName} reset={passwordReset} />
      )}
      {isActive && conflict && (
        <ConflictDialog
          message={conflict}
          onContinue={() => setConflict("")}
          onReload={() => onReload?.()}
        />
      )}
    </>
  );
}

/** The order in which the boxes were marked does not matter. */
function isSameChoice(chosen: string[], stored: string[]) {
  return (
    chosen.length === stored.length && stored.every((id) => chosen.includes(id))
  );
}
