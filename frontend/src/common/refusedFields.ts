/** How many fields of a form need fixing (CNV-18). */
export function refusedSummary(fields: number) {
  return fields === 1
    ? "Falta corrigir 1 campo. Ele está destacado abaixo."
    : `Falta corrigir ${fields} campos. Eles estão destacados abaixo.`;
}
