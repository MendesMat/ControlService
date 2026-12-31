import type { ChangeEvent, ComponentProps } from "react";
import { digitsOf, type Mask, masked } from "./masks";
import { TextField } from "./TextField";

type MaskedFieldProps = Omit<ComponentProps<typeof TextField>, "onChange"> & {
  mask: Mask;
  onChange: (value: string) => void;
};

/** A field that formats its number while the person types (CNV-21). */
export function MaskedField({
  mask,
  onChange,
  ...fieldProps
}: MaskedFieldProps) {
  function format(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const typed = input.value;
    const before = digitsOf(typed.slice(0, input.selectionStart!)).length;
    const shown = masked(mask, typed);
    // React leaves the cursor alone when the field already has the value; otherwise it would
    // send the cursor to the end.
    input.value = shown;
    // Delete would otherwise stop before a separator, which the mask puts back.
    const isForward =
      (event.nativeEvent as InputEvent).inputType === "deleteContentForward";
    const cursor = isForward
      ? positionBefore(shown, before)
      : positionAfter(shown, before);
    input.setSelectionRange(cursor, cursor);
    onChange(shown);
  }

  return <TextField inputMode="numeric" onChange={format} {...fieldProps} />;
}

/** Right after the digit of that order. */
function positionAfter(text: string, digits: number) {
  let position = 0;
  for (let found = 0; found < digits; position++) {
    if (/\d/.test(text[position])) found++;
  }
  return position;
}

/** Right before the digit that follows that many, or at the end. */
function positionBefore(text: string, digits: number) {
  const after = positionAfter(text, digits);
  const next = text.slice(after).search(/\d/);
  return next < 0 ? text.length : after + next;
}
