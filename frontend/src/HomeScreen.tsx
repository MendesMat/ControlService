import { ApiError } from "./common/ApiError";
import { Notice } from "./common/Notice";
import { PageTitle } from "./common/PageTitle";
import { TopBar } from "./common/TopBar";

export function HomeScreen() {
  return (
    <>
      <TopBar>
        <button type="button">Sair</button>
      </TopBar>
      <main>
        {failure && <Notice tone="error" message={failure} />}
        <PageTitle>Control Service</PageTitle>
      </main>
    </>
  );
}
