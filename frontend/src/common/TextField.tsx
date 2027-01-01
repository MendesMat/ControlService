import { type ComponentProps, useId } from "react";

type TextFieldProps = ComponentProps<"input"> & {
  label: string;
  hint?: string;
  error?: string;
};

export function TextField({
  label,
  hint,
  error,
  ...inputProps
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [error && errorId, hint && hintId]
    .filter(Boolean)
    .join(" ");
  const fieldAttributes = {
    className: "input",
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
  } as const;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {inputProps.disabled ? (
        // A disabled field cannot be scrolled, so the text takes as many lines as it needs. It gets no
        // example text, which would look like content or like an invitation to type (CNV-22).
        <textarea
          {...fieldAttributes}
          value={inputProps.value}
          rows={2}
          disabled
        />
      ) : (
        <input {...fieldAttributes} {...inputProps} />
      )}
      {hint && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
