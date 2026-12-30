import { useId } from "react";
import { type AccessLevel, accessLevels, type Area } from "../common/access";
import { Notice } from "../common/Notice";

/** The chosen level of each screen, by key. */
export type Levels = Partial<Record<string, AccessLevel>>;

type AreaLevelsProps = {
  area: Area;
  levels: Levels;
  readOnly?: boolean;
  onChange: (changed: Levels) => void;
  /** What happened when every screen of the area was changed at once. */
  message?: string;
  onChangeAll: (level: AccessLevel) => void;
};

export function AreaLevels({
  area,
  levels,
  readOnly = false,
  onChange,
  message,
  onChangeAll,
}: AreaLevelsProps) {
  // Two tabs can show this form at once, so the radios of one are not those of the other.
  const id = useId();
  const levelOf = (screenKey: string) => levels[screenKey] ?? "negado";
  const [first, ...others] = area.screens.map((screen) => levelOf(screen.key));
  const commonLevel = others.every((level) => level === first) ? first : "";

  return (
    <div className="area">
      <h3 className="area-title" id={`${id}-title`}>
        {area.label}
      </h3>
      {!readOnly && (
        <div className="field">
          <label className="field-label" htmlFor={`${id}-all`}>
            Mudar todas desta área para
          </label>
          <select
            className="input"
            id={`${id}-all`}
            aria-describedby={`${id}-title`}
            value={commonLevel}
            onChange={(event) => onChangeAll(event.target.value as AccessLevel)}
          >
            <option value="" disabled>
              Escolha
            </option>
            {accessLevels.map((level) => (
              <option key={level.id} value={level.id}>
                {level.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {message && <Notice tone="info" message={message} />}
      {area.screens.map((screen) => (
        <fieldset className="screen-levels" key={screen.key}>
          <legend>{screen.label}</legend>
          <div className="level-options">
            {accessLevels.map((level) => (
              <label className="level-option" key={level.id}>
                <input
                  type="radio"
                  disabled={readOnly}
                  name={`${id}-${screen.key}`}
                  checked={levelOf(screen.key) === level.id}
                  onChange={() => onChange({ [screen.key]: level.id })}
                />
                {level.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
