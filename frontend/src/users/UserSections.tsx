import type { ChangeEvent } from "react";
import { MaskedField } from "../common/MaskedField";
import { TextField } from "../common/TextField";
import { SelectField } from "./SelectField";
import type { UserField } from "./userForm";

/** What ties a field to the form: its value, its error and what changes it. */
export type Bind = (field: UserField) => {
  name: UserField;
  autoComplete: string;
  error?: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
};

export type BindMasked = (field: UserField) => Omit<
  ReturnType<Bind>,
  "onChange"
> & {
  onChange: (value: string) => void;
};

const bloodTypes = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const withoutCorrection = {
  autoCapitalize: "none",
  autoCorrect: "off",
  spellCheck: false,
};

export function PersonalSection({
  bind,
  bindMasked,
}: {
  bind: Bind;
  bindMasked: BindMasked;
}) {
  return (
    <section className="card stack">
      <h2 className="section-title">Dados pessoais</h2>
      <TextField label="Nome completo" {...bind("fullName")} />
      <TextField
        label="Nome de exibição"
        hint="É como a pessoa aparece no sistema. Precisa ser diferente para cada pessoa. Ex.: Ana Souza."
        {...bind("displayName")}
      />
      <div className="field-row">
        <MaskedField
          mask="cpf"
          label="CPF (opcional)"
          placeholder="000.000.000-00"
          {...bindMasked("cpf")}
        />
        <TextField label="RG (opcional)" {...bind("rg")} />
      </div>
      <div className="field-row">
        <MaskedField
          mask="date"
          label="Data de nascimento (opcional)"
          placeholder="dd/mm/aaaa"
          {...bindMasked("birthDate")}
        />
        <SelectField label="Tipo sanguíneo (opcional)" {...bind("bloodType")}>
          <option value="">Não informado</option>
          {bloodTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </SelectField>
      </div>
    </section>
  );
}

export function AccessSection({
  bind,
  onLoginTyped,
  isNew,
}: {
  bind: Bind;
  onLoginTyped: (value: string) => void;
  isNew: boolean;
}) {
  const login = bind("login");

  return (
    <section className="card stack">
      <h2 className="section-title">Acesso ao sistema</h2>
      <div className="field-row">
        <TextField
          label="Login"
          hint="Usado para entrar no sistema. Sugerido a partir do nome completo."
          {...withoutCorrection}
          {...login}
          onChange={(event) => {
            onLoginTyped(event.target.value);
            login.onChange(event);
          }}
        />
        {isNew && (
          <TextField
            label="Senha temporária"
            hint="Pelo menos 8 caracteres. Anote e passe para a pessoa: ela vai criar a própria senha ao entrar."
            {...withoutCorrection}
            {...bind("temporaryPassword")}
          />
        )}
      </div>
      <TextField
        label="E-mail (opcional)"
        hint="Só para contato. Pode ser o mesmo de outra pessoa, como o e-mail de um setor."
        inputMode="email"
        {...withoutCorrection}
        {...bind("email")}
      />
    </section>
  );
}

export function ContactSection({
  bind,
  bindMasked,
}: {
  bind: Bind;
  bindMasked: BindMasked;
}) {
  return (
    <section className="card stack">
      <h2 className="section-title">Telefone e endereço (opcional)</h2>
      <div className="field-row">
        <MaskedField
          mask="phone"
          label="Telefone"
          type="tel"
          placeholder="(00) 00000-0000"
          {...bindMasked("phone")}
        />
        <MaskedField
          mask="cep"
          label="CEP"
          placeholder="00000-000"
          {...bindMasked("address.cep")}
        />
      </div>
      <TextField label="Rua" {...bind("address.street")} />
      <div className="field-row">
        <TextField label="Número" {...bind("address.number")} />
        <TextField
          label="Complemento"
          placeholder="Ex.: apto 101"
          {...bind("address.complement")}
        />
      </div>
      <div className="field-row">
        <TextField label="Bairro" {...bind("address.district")} />
        <TextField label="Cidade" {...bind("address.city")} />
      </div>
    </section>
  );
}

export function EmergencySection({
  bind,
  bindMasked,
}: {
  bind: Bind;
  bindMasked: BindMasked;
}) {
  return (
    <section className="card stack">
      <h2 className="section-title">Contato de emergência (opcional)</h2>
      <p className="section-hint">
        Pessoa para avisar em caso de acidente ou urgência.
      </p>
      <div className="field-row">
        <TextField label="Nome do contato" {...bind("emergencyContact.name")} />
        <TextField
          label="Parentesco"
          placeholder="Ex.: mãe, irmão"
          {...bind("emergencyContact.relationship")}
        />
      </div>
      <MaskedField
        mask="phone"
        label="Telefone do contato"
        type="tel"
        placeholder="(00) 00000-0000"
        {...bindMasked("emergencyContact.phone")}
      />
    </section>
  );
}
