// CNV-11: when something was done, in Brasília time.

const timeZone = "America/Sao_Paulo";
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone });
const time = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone });

export function when(instant: string) {
  const moment = new Date(instant);

  return `em ${date.format(moment)} às ${time.format(moment)}`;
}
