/** The first letter of the first and last names; with a single name, its first two letters. */
export function initials(displayName: string) {
  const [first, ...others] = displayName.trim().split(/\s+/);
  const last = others.at(-1);
  const letters = last ? first[0] + last[0] : first.slice(0, 2);

  return letters.toLocaleUpperCase("pt-BR");
}
