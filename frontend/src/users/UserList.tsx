import { useCallback, useEffect, useState } from "react";
import { canEdit } from "../common/access";
import { Button } from "../common/Button";
import { ListReading } from "../common/ListReading";
import { PageTitle } from "../common/PageTitle";
import { RecordLink } from "../common/RecordLink";
import { SystemTag } from "../common/SystemTag";
import type { ScreenProps } from "../common/screen";
import { TextField } from "../common/TextField";
import { useList } from "../common/useList";
import { SelectField } from "./SelectField";
import {
  pageSize,
  searchUsers,
  type StatusFilter,
  type UserPage,
  type UserSearch,
  type UserSummary,
} from "./usersApi";
import "../common/list-table.css";
import "./users.css";

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: "active", label: "Ativos" },
  { value: "inactive", label: "Só desativados" },
  { value: "all", label: "Todos" },
];

/** How long after the last key the search happens. */
const searchDelay = 300;

export function UserList({
  isActive,
  level,
  screenKey,
  onNavigate,
  onOpenTab,
}: ScreenProps) {
  const [query, setQuery] = useState<UserSearch>({
    page: 1,
    search: "",
    status: "active",
  });
  const [text, setText] = useState(query.search);
  // The answer keeps what was searched: the field may already say something else.
  const read = useCallback(
    async () => ({ ...(await searchUsers(query)), search: query.search }),
    [query],
  );
  const { list, failure, tryAgain } = useList(read, isActive);

  useEffect(() => {
    if (text === query.search) return;
    const wait = setTimeout(
      () => setQuery({ ...query, search: text, page: 1 }),
      searchDelay,
    );
    return () => clearTimeout(wait);
  }, [text, query]);

  // API-17: the page asked for may be gone, when users left the list since the total was read.
  // Adjusted while rendering, and only for the answer to the page still asked for.
  if (list?.page === query.page && query.page > lastPageOf(list.totalCount)) {
    setQuery({ ...query, page: lastPageOf(list.totalCount) });
  }

  return (
    <>
      <PageTitle>Usuários</PageTitle>
      <p className="lead">
        Pessoas que entram no sistema e os perfis que definem o que cada uma
        pode fazer.
      </p>
      {canEdit(level) && (
        <div className="user-actions actions">
          <Button type="button" onClick={() => onNavigate({ kind: "new" })}>
            Novo usuário
          </Button>
        </div>
      )}
      <div className="user-filters">
        <TextField
          label="Buscar por nome, login ou CPF"
          type="search"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <StatusField
          value={query.status}
          onChange={(status) => setQuery({ ...query, status, page: 1 })}
        />
      </div>
      <ListReading
        failure={failure}
        hasList={list !== null}
        onTryAgain={tryAgain}
      />
      {list && list.items.length > 0 && (
        <UserTable
          users={list.items}
          screenKey={screenKey}
          onNavigate={onNavigate}
          onOpenTab={onOpenTab}
        />
      )}
      <ListSummary
        list={list}
        onPageChange={(page) => setQuery({ ...query, page })}
      />
    </>
  );
}

/** An empty list still has one page. */
function lastPageOf(totalCount: number) {
  return Math.max(1, Math.ceil(totalCount / pageSize));
}

/**
 * The total, or why there is nobody, and the pages. It is on screen before the list, so that
 * screen readers hear what arrives in it.
 */
function ListSummary({
  list,
  onPageChange,
}: {
  list: (UserPage & { search: string }) | null;
  onPageChange: (page: number) => void;
}) {
  const lastPage = lastPageOf(list?.totalCount ?? 0);
  const page = Math.min(list?.page ?? 1, lastPage);

  return (
    <div className="pagination">
      <p role="status">{list && summaryOf(list)}</p>
      {lastPage > 1 && (
        <>
          <p>
            Página {page} de {lastPage}
          </p>
          <div className="actions">
            <Button
              type="button"
              variant="secondary"
              busy={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="secondary"
              busy={page >= lastPage}
              onClick={() => onPageChange(page + 1)}
            >
              Próxima
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function summaryOf({ totalCount, search }: UserPage & { search: string }) {
  if (totalCount === 0) {
    if (!search.trim()) return "Nenhum usuário nesta situação.";
    return "Nenhum usuário encontrado. Confira a escrita da busca e a situação escolhida.";
  }
  return totalCount === 1 ? "1 usuário" : `${totalCount} usuários`;
}

function StatusField({
  value,
  onChange,
}: {
  value: StatusFilter;
  onChange: (value: StatusFilter) => void;
}) {
  return (
    <SelectField
      label="Situação"
      value={value}
      onChange={(event) => onChange(event.target.value as StatusFilter)}
    >
      {statusOptions.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </SelectField>
  );
}

/**
 * `data-label` names each value where the narrow screen hides the header (users.css). The roles
 * are declared because a browser drops those of a table that stops being displayed as one.
 */
function UserTable({
  users,
  ...links
}: { users: UserSummary[] } & Pick<
  ScreenProps,
  "screenKey" | "onNavigate" | "onOpenTab"
>) {
  return (
    <div className="card list-card">
      <table className="list-table user-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              Nome
            </th>
            <th scope="col" role="columnheader">
              Login
            </th>
            <th scope="col" role="columnheader">
              Situação
            </th>
            <th scope="col" role="columnheader">
              Perfis
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {users.map((user) => (
            <tr key={user.id} role="row">
              <td role="cell" data-label="Nome">
                <strong>
                  <RecordLink id={user.id} {...links}>
                    {user.displayName}
                  </RecordLink>
                </strong>{" "}
                {user.isSystem && <SystemTag />}
                <p className="list-secondary">{user.fullName}</p>
              </td>
              <td role="cell" data-label="Login">
                {user.login}
              </td>
              <td role="cell" data-label="Situação">
                {user.status === "active" ? "Ativo" : "Desativado"}
              </td>
              <td role="cell" data-label="Perfis">
                {user.profileNames.join(", ") || "Nenhum perfil"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
