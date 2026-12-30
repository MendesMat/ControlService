import { useId } from "react";
import { type AccessLevel, accessLevels, type Area } from "../common/access";

/** The chosen level of each screen, by key. */
export type Levels = Partial<Record<string, AccessLevel>>;

type AreaLevelsProps = {
  area: Area;
  levels: Levels;
  onChange: (changed: Levels) => void;
};

export function AreaLevels({ area, levels, onChange }: AreaLevelsProps) {
  // Two tabs can show this form at once, so the radios of one are not those of the other.
  const id = useId();

  return (
    <div className="area">
      <h3 className="area-title">{area.label}</h3>
      {area.screens.map((screen) => (
        <fieldset className="screen-levels" key={screen.key}>
          <legend>{screen.label}</legend>
          <div className="level-options">
            {accessLevels.map((level) => (
              <label className="level-option" key={level.id}>
                <input
                  type="radio"
                  name={`${id}-${screen.key}`}
                  checked={(levels[screen.key] ?? "negado") === level.id}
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
