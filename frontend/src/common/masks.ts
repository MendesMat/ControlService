/** How each number is shown while it is typed (CNV-07, CNV-21); each `0` takes a digit. */
const patterns = {
  cpf: () => "000.000.000-00",
  cep: () => "00000-000",
  date: () => "00/00/0000",
  /** A mobile number has one digit more than a landline. */
  phone: (digits: string) =>
    digits.length > 10 ? "(00) 00000-0000" : "(00) 0000-0000",
};

export type Mask = keyof typeof patterns;

export const digitsOf = (text: string) => text.replace(/\D/g, "");

/**
 * A separator only appears once there is a digit after it. With more digits than fit, they are
 * all shown without the mask, so that nothing is cut and the API refuses the number.
 */
export function masked(mask: Mask, text: string) {
  const digits = digitsOf(text);
  const pattern = patterns[mask](digits);
  if (digits.length > digitsOf(pattern).length) return digits;

  let shown = "";
  let literals = "";
  let taken = 0;
  for (const slot of pattern) {
    if (taken === digits.length) break;
    if (slot !== "0") {
      literals += slot;
      continue;
    }
    shown += literals + digits[taken++];
    literals = "";
  }
  return shown;
}
