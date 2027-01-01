import { type ReactNode, useId } from "react";
import { ListReading } from "../common/ListReading";
import { SystemTag } from "../common/SystemTag";
import type { ProfileOption } from "./usersApi";

type ProfileChoicesProps = {
  reading: {
    list: ProfileOption[] | null;
    failure: string;
    tryAgain: () => void;
  };
  chosen: string[];
  onChange: (chosen: string[]) => void;
  readOnly: boolean;
  /** What comes after the explanation of the profiles. */
  children?: ReactNode;
};

/** One box for each profile the person may have (USR-47). */
export function ProfileChoices({
  reading: { list, failure, tryAgain },
  chosen,
  onChange,
  readOnly,
  children,
}: ProfileChoicesProps) {
  const titleId = useId();

  return (
    <section className="card stack">
      <h2 className="section-title" id={titleId}>
        Perfis de permissão
      </h2>
      <p className="section-hint">
        Quando a pessoa tem mais de um perfil, vale o nível de acesso mais alto
        em cada tela. Sem nenhum perfil, ela consegue entrar no sistema, mas não
        vê nenhuma tela.
      </p>
      {children}
      <ListReading
        failure={failure}
        hasList={list !== null}
        onTryAgain={tryAgain}
      />
      {list && (
        <div className="profile-choices" role="group" aria-labelledby={titleId}>
          {list.map((profile) => (
            <ProfileChoice
              key={profile.id}
              profile={profile}
              checked={chosen.includes(profile.id)}
              disabled={readOnly}
              onToggle={(checked) =>
                onChange(
                  checked
                    ? [...chosen, profile.id]
                    : chosen.filter((id) => id !== profile.id),
                )
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ProfileChoice({
  profile,
  checked,
  disabled,
  onToggle,
}: {
  profile: ProfileOption;
  checked: boolean;
  disabled: boolean;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <label className="profile-choice">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onToggle(event.target.checked)}
      />
      <span>
        <strong>{profile.name}</strong> {profile.isSystem && <SystemTag />}
        <span className="profile-description">
          {profile.description || "Sem descrição."}
        </span>
      </span>
    </label>
  );
}
