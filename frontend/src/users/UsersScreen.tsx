import { ListReading } from "../common/ListReading";
import { PageTitle } from "../common/PageTitle";
import type { ScreenProps } from "../common/screen";
import { useList } from "../common/useList";
import { searchUsers, type UserSummary } from "./usersApi";

const readUsers = () =>
  searchUsers({ page: 1, search: "", status: "active" });

export function UsersScreen({ isActive }: ScreenProps) {
  const { list, failure, tryAgain } = useList(readUsers, isActive);

  return (
    <>
      <PageTitle>Usuários</PageTitle>
      <p className="lead">
        Pessoas que entram no sistema e os perfis que definem o que cada uma
        pode fazer.
      </p>
      <ListReading
        failure={failure}
        hasList={list !== null}
        onTryAgain={tryAgain}
      />
      {list && <UserTable users={list.items} />}
    </>
  );
}

function UserTable({ users }: { users: UserSummary[] }) {
  return (
    <div className="card">
      <table>
        <thead>
          <tr>
            <th scope="col">Nome</th>
            <th scope="col">Login</th>
            <th scope="col">Situação</th>
            <th scope="col">Perfis</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <td>
                <strong>{user.displayName}</strong>{" "}
                {user.isSystem && <span className="tag">Sistema</span>}
                <p>{user.fullName}</p>
              </td>
              <td>{user.login}</td>
              <td>{user.status === "active" ? "Ativo" : "Desativado"}</td>
              <td>{user.profileNames.join(", ") || "Nenhum perfil"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
