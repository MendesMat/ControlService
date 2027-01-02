# Front-end

The front-end is written in React with TypeScript, lives in [`frontend/`](../../frontend/) and is served by the API from the Docker image (decisions 35 and 36 of the [decisions document](../decisoes-de-arquitetura.md)). **So far it has the sign-in screen, the screen of the mandatory password change, the frame of the system (top bar, menu by permission, tabs and home screen), on the Permissões screen, the list of profiles and the form to create, see, change, duplicate and delete one, with a question before discarding what was typed, a history and a Back button in each tab, and, on the Usuários screen, the list of users with search, status filter and pages, and the form to register, see and change one, with the buttons of the Manager to deactivate, reactivate and reset the password; the other screens are under construction:** milestone [M2](https://github.com/MendesMat/ControlService/milestone/2) builds the rest.

Back-end work does not need this document: the contract between both sides is in the [API conventions](../api/conventions.md) and in each [feature](../product/features/). Read it when working on the front-end.

## Project and commands

| Path | Content |
|---|---|
| `frontend/src/App.tsx` | Puts the system together, as `Program.cs` does in the back-end, and may import everything |
| `frontend/src/layout/` | The frame of the system shown after sign-in: top bar, side menu with the screen search, theme button, tab bar, routes, home screen, the screen under construction and the screen without access. It reads `GET /api/v1/me` and `GET /api/v1/screens`. It puts features inside the frame, so it may import them |
| `frontend/src/auth/` | The sign-in and new password screens, the **Sair** button and the calls `signIn`, `changePassword` and `signOut` |
| `frontend/src/permission-profiles/` | The list of profiles and the form of one (new, existing or copy), on the Permissões screen, and their calls to the API |
| `frontend/src/users/` | The list of users and the form of one (new or existing), on the Usuários screen, and their calls to the API |
| `frontend/src/common/` | What any feature uses: HTTP client, session (`session.ts`), `ApiError`, error message, field, button, confirmation dialog, conflict dialog (CNV-14), authorship footer (CNV-11), masked field (CNV-21), summary of refused fields (CNV-18), refused form, report of the form state to the tab, icon, middle button of a link, notice, title with the Back button, top bar, screen catalog and access levels (`access.ts`), what the lists share (their reading, the styles of their table, the link that covers a row and the mark "Sistema"), what the records share (their reading, reading again, what shows when one cannot be read and the notice of the Reader), the styles of the record forms, what the frame gives to a screen, including the way back, and what its form tells back (`screen.ts`), colors and measures |
| `frontend/src/testing/` | The hand-written substitutes of `fetch`, `navigator.locks`, `matchMedia` and the `<dialog>` of the browser used by the tests, the menu data they answer with, the helpers that open the system and the setup that clears the address before each test |
| `frontend/index.html` | The page the browser loads |
| `frontend/vite.config.ts` | Development server, the `/api` proxy and the test settings |
| `frontend/package.json` | Packages, their versions and the commands |

There is one folder per feature, with the names of the back-end, and `layout/` for the frame. `common/` imports nothing from outside it, and a feature imports only `common/`; `npm run lint` refuses any other import (tests are free). The screens already built are listed in `layout/readyScreens.ts`. The four layers of the back-end are not copied here: the business rules live only there (CNV-01).

The project needs Node.js 24. Run the commands from `frontend/`, after `npm ci`:

| Command | What it does |
|---|---|
| `npm run dev` | Serves the page at `http://localhost:5173` and forwards `/api` to `https://localhost:7243` |
| `npm run check` | Formats, lints, tests and builds; run it before a pull request |
| `npm test` | Runs the tests (Vitest and Testing Library) |
| `npm run lint` | Lints with oxlint; a warning fails |
| `npm run format` / `npm run format:check` | Formats with Prettier, or only checks |
| `npm run build` | Checks the types and writes the final files to `dist/` |

The main flows are also tested in a real browser, from the back-end ([browser tests](../agents/guides/testing.md#browser-tests)): run them after changing a screen they walk through.

Locally, Vite serves the pages; the API serves them only when its `wwwroot` folder has the build, which the Docker image does ([how to build it](../../backend/ControlService/README.md#gerar-e-testar-a-imagem-da-api)). Unknown addresses answer 404 instead of the start page, so the screen routes go after the `#`.

The AppHost also starts the front-end ([local environment](../agents/guides/local-environment.md#running-the-system)).

## The prototype

[`prototype/control-service-erp.html`](prototype/control-service-erp.html) is a single-file demonstration, opened straight in the browser, that was built before the back-end. It has the navigation and the Users and Permissions screens, and it simulates the back-end inside the page.

- It is the **model of look, texts and behavior**. Its code is **not** reused.
- Where it and [`docs/`](../README.md) disagree, `docs/` wins. A text that exists only in the prototype is approved when the screen is surveyed, and enters the feature document (CNV-16).
- It is **temporary**: it leaves the repository at the end of M2, when its screens exist in the system.

Its access screens follow the model with e-mail links, postponed on 2026-10-05. Do not copy them: see [differences between the prototype and the real system](#differences-between-the-prototype-and-the-real-system).

## Menu

The menu is a list of areas, each with name, icon and screens. Each screen declares its **key** and **name** explicitly ([screen keys](../product/overview.md#screen-keys)).

The menu shows only the screens the person can access and hides areas without any visible screen (PERM-08). It has a screen search, "Buscar tela…" (NAV-01). Areas and screens come from `GET /api/v1/screens`, in the order of the API; each area has an icon, drawn in `common/Icon.tsx`. Areas start closed and only one stays open at a time; opening a screen keeps its area open. During a search the areas with results are open, clicking one of them clears the search and opens it, and Enter with a blank search does nothing. Someone without any screen sees an empty menu, without the search (PERM-10).

The page reads the menu again after a record is saved and when the API answers 403 `forbidden`, without clearing the screen; if that reading fails, the menu stays as it was (PERM-14).

Each choice opens a [tab](#tabs-and-navigation). The menu marks with `aria-current` the screen of the active tab.

### Rules of the frame

| ID | Rule |
|---|---|
| NAV-15 | **Menu button.** It hides or shows the side menu. On a computer the choice is kept in `control-service:sidebar-hidden`. Up to 900 px wide, the menu starts closed, opens over the content, closes when a screen is chosen and does not change the choice. |
| NAV-16 | **Theme button.** It switches between light and dark and keeps the choice in `control-service:theme`. Without a choice, or with any other value stored, the system follows the device. The choice also applies to the sign-in screen. |
| NAV-17 | **Loading the menu.** After signing in, resuming the session or changing the temporary password, the page reads who is signed in and the screens. Meanwhile it shows "Control Service" and "Carregando…"; if it fails, the message of the error, **Tentar de novo** and **Sair**. With a mandatory change, it reads only after it. |
| NAV-18 | **Screen under construction.** Every screen not built yet shows its name, its area and "Tela em construção". |

### Texts of the frame

| Situation | Text |
|---|---|
| Title of the home screen | Olá, *{primeiro nome}* |
| Home screen | Escolha uma tela no menu para começar. |
| Menu did not load | Tentar de novo |
| Menu button | Menu |
| Name of the menu for screen readers | Menu principal |
| Name of the search field | Buscar tela |
| Search without results | Nenhuma tela encontrada para “*{busca}*”. Confira a escrita ou apague a busca. |
| Theme button | Mudar para tema escuro / Mudar para tema claro |
| Below the title of a screen | Área: *{área}* |
| Screen under construction | **Tela em construção** Esta tela ainda não tem conteúdo. Ela já está no lugar certo do menu e será preenchida nas próximas etapas. |
| Name of the tab bar for screen readers | Abas abertas |
| Button that closes a tab | Fechar aba *{nome}* |
| Back button of a tab, name and hover text (NAV-05) | Voltar para *{nome da aba naquela tela}* |
| Screen reader, after the name of a tab with changes not saved (NAV-07) | (não salvo) |
| Question of closing a tab or of "Cancelar" (NAV-07) | **Descartar as alterações?** As alterações em “*{nome da aba}*” ainda não foram salvas e serão perdidas. |
| Buttons of that question | Continuar editando / Descartar alterações |
| Question of **Sair** (AUTH-38) | **Sair com alterações não salvas?** Algumas abas têm alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas. |
| Buttons of that question | Continuar aqui / Sair sem salvar |
| Tab limit (NAV-11) | Você já tem 15 abas abertas. Feche alguma que não esteja usando para abrir outra. |
| Address that does not exist (NAV-13) | Esta tela não existe. Confira o endereço ou escolha uma tela no menu. |

## Tabs and navigation

These rules were defined with the product owner and apply to every screen. "Part" is the order in which the tabs are delivered, in four parts.

| ID | Rule | Delivered by |
|---|---|---|
| NAV-01 | **Screen search.** "Buscar tela…" filters the menu's screens while the person types, ignoring accents and case; typing an area name shows all its screens, and Enter opens the first result in a new tab. | [Issue 145](https://github.com/MendesMat/ControlService/issues/145) |
| NAV-02 | **Only the menu opens tabs** (the exceptions are in NAV-04). Each click on a menu screen opens a new tab, even if that screen is already open. That is how someone works with the same screen twice, such as two user records at once. | Part 1, [issue 146](https://github.com/MendesMat/ControlService/issues/146) |
| NAV-03 | **Inside a tab, navigation stays in the tab.** "Novo usuário", clicking a list row, "Duplicar perfil", "Cancelar" and saving replace the tab's content. The tab name and the address follow the screen shown, the focus goes to its title and the notices at the top go. The tab shows the name of the open record. There is no breadcrumb trail. | With the screens that navigate, from [issue 147](https://github.com/MendesMat/ControlService/issues/147) |
| NAV-04 | **Exceptions that open a new tab:** the "Permissões" link inside the user form (so the person does not lose what they typed; the text next to it says so, and it appears only to people with access to Permissões), and Ctrl + click, Shift + click or middle click on any link or list row, as in a browser. The new tab becomes the active one. | With the screens that have these links, from [issue 149](https://github.com/MendesMat/ControlService/issues/149) |
| NAV-05 | **Back.** Each tab keeps its own history of the screens the person went through. With a previous screen, a left-arrow button comes before the title; its name for screen readers and its hover text are "Voltar para *{name of the tab on that screen}*". Going back shows that screen in the same tab, with its name, address and the focus on the title; a record is read again. A record opened directly (address, or Ctrl + click) has no button. The browser's Back button does the same, on the active tab only: without a previous screen it changes nothing in the system, never switches tabs or reopens a closed one, and Forward does nothing. Until the first navigation inside a tab, there is no step to undo, so the browser's Back leaves the system, as on any site; with changes not saved, the browser asks first (NAV-08). | Part 3, [issue 152](https://github.com/MendesMat/ControlService/issues/152) |
| NAV-06 | After saving, deleting, deactivating, reactivating, **Cancelar** or **Voltar para a lista**, the tab returns to the list and **what came after it leaves the history**, so going back from the list does not reopen a finished record. | Part 3, [issue 152](https://github.com/MendesMat/ControlService/issues/152) |
| NAV-07 | **Unsaved changes.** While a form differs from how it opened, its tab has a dot next to the name and, for screen readers, "(não salvo)". The mark goes when the form goes back to how it opened, is saved or discarded, or leaves the screen (PERM-09). Closing the tab, by its button or by Delete, **Cancelar** and duplicating ask for confirmation ("Descartar as alterações?"), only when there are changes; closing a tab that is not the active one asks without switching to it. The focus starts on "Continuar editando", Esc does the same as that button, and who goes on returns to where they were. Going back, by the button or by the browser, asks too, and who continues stays on the form with its address. Signing out: AUTH-38. | Part 2, [issue 148](https://github.com/MendesMat/ControlService/issues/148) |
| NAV-08 | With unsaved changes, or while a form is being saved, **closing or reloading the page** makes the browser warn too, with its own text. | Part 2, [issue 148](https://github.com/MendesMat/ControlService/issues/148) |
| NAV-19 | **While saving or deleting.** The button that closes the tab being saved and **Sair** do not answer and look disabled (`aria-disabled`), since the record may already be stored; the Back button of that tab does not answer either, nor does the browser's change the screen; the other tabs close as usual. The mark of the tab stays as it was before saving. | Part 2, [issue 148](https://github.com/MendesMat/ControlService/issues/148) |
| NAV-09 | **After saving, deleting, deactivating or reactivating,** the tab returns to the updated list. The list of a tab keeps its search, filter and page on every return to it from a record in that tab. Lists open in other tabs refresh when the person returns to them. Forms open in other tabs never refresh, so nothing being typed is lost; the exception is the options of profiles in the user form (USR-47). A list is read again each time the person returns to its tab; the previous one stays on the screen until the new one arrives and, if the reading fails, stays below the error. A late answer is discarded. | With the screens, from [issue 147](https://github.com/MendesMat/ControlService/issues/147) |
| NAV-10 | **Home.** The welcome screen appears only when no tab is open, and then the tab bar is hidden. Closing the last tab shows Home again. Closing the active tab opens the one on its right or, without it, on its left, and the focus goes to it; closing another tab keeps the active one, which takes the focus. | Part 1, [issue 146](https://github.com/MendesMat/ControlService/issues/146) |
| NAV-11 | **Limit.** At most 15 tabs. Opening more asks to close one first: the notice appears at the top of the content, the focus goes to the active tab and, on a narrow screen, the menu closes. | Part 1, [issue 146](https://github.com/MendesMat/ControlService/issues/146) |
| NAV-12 | **Keyboard.** With the focus on a tab, the arrow keys switch tabs, Home and End go to the first and last, and Delete closes the tab. The arrows go around: after the last comes the first. | Part 1, [issue 146](https://github.com/MendesMat/ControlService/issues/146) |
| NAV-13 | **The page address follows the active tab** ([routes](#routes)). Only a navigation inside a tab adds steps to the history of the browser. Opening the system with one of these addresses opens that screen in a tab, when the session is resumed or after the person signs in. With the system open, a changed address goes to the tab that already shows the screen or opens one; `#/` with tabs open changes nothing. An address that does not exist shows a notice and opens no tab. A screen without access opens a tab with its name and the message of PERM-09. **Sair** takes the address to `#/`. | Part 1, [issue 146](https://github.com/MendesMat/ControlService/issues/146) |
| NAV-14 | **Each person's tabs are kept**, with route and history, and the active tab, and are reopened when the same person signs in again. If someone else signs in, the tabs are replaced by theirs. | Part 4, [issue 153](https://github.com/MendesMat/ControlService/issues/153) |
| NAV-20 | **Scrolling.** The tab bar stays at the top, and what takes the focus is not left behind it. Each tab keeps its place on the page and returns to it when the person comes back. A screen opened inside a tab starts at the top. The Back button, the browser's Back, **Cancelar** and **Voltar para a lista** put the list back where it was. After saving, deleting, deactivating or reactivating, and when a notice appears at the top of the content, the page goes to the top. | Part 3, [issue 152](https://github.com/MendesMat/ControlService/issues/152) |

Opening, switching or closing a tab also removes the notices at the top of the content, such as "Senha criada. Tudo pronto para começar." or why **Sair** failed.

## Routes

The page address follows the active tab (NAV-13):

```
#/{area}/{screen}                     list                   #/gerenciamento/usuarios
#/{area}/{screen}/novo                new record             #/gerenciamento/usuarios/novo
#/{area}/{screen}/{id}                existing record        #/gerenciamento/usuarios/{id}
#/{area}/{screen}/novo?copiar={id}    copy of a profile      #/gerenciamento/permissoes/novo?copiar={id}
#/                                    Home (no tabs)
```

The sign-in screen has no route: it does not change the address, which keeps where someone who is about to sign in wants to go.

**So far** the lists (`#/{area}/{screen}`) and Home exist; the new and the existing record on Permissões and Usuários; and the copy only on Permissões. `{id}` is a GUID, and any other address is one that does not exist. Going to an address selects the tab that already shows it. The routes are in `layout/routes.ts` and the use of the history of the browser in `layout/useBrowserHistory.ts`, without a package (decision 38).

## Preferences stored in the browser

Stored in each person's `localStorage`; not business data.

| Key | Content |
|---|---|
| `control-service:theme` | `light` or `dark`, when the person chose a theme. Without it, the system follows the device theme |
| `control-service:sidebar-hidden` | `true` when the person hid the side menu on a computer |
| `control-service:abas:{user id}` | Each person's open tabs (NAV-14) |

## Themes and colors

Every color and measure is a CSS variable in [`common/theme.css`](../../frontend/src/common/theme.css). Each color declares its light and dark values with `light-dark()`: the theme follows the device unless the person chose one with the theme button (NAV-16). The main color tokens are `--bg` (content background), `--surface` (cards and top bar), `--ink` and `--ink-muted` (text), `--line` and `--field-border` (borders) and `--danger*` (errors and deletions). The example text inside an empty field uses `--ink-muted`. A disabled field has the `--bg` ground and the `--line` border, with the text still in `--ink` (CNV-22). A disabled text field is a `<textarea>` that grows until the whole text fits (`field-sizing: content`), because a disabled field cannot be scrolled; in a browser without that property it keeps two lines. The font is Atkinson Hyperlegible, served by the system itself; if it fails to load, the browser falls back to the system font.

Use only these measures:

| What | Values |
|---|---|
| Font sizes | 16, 18 and 24 px; no text below 16 px |
| Spaces between and inside elements | 4, 8, 12, 16, 24 and 32 px |
| Rounded corners | 8 px on fields and buttons, 12 px on cards |
| Clickable items | At least 44 px |

## Accessibility

The menu uses buttons with `aria-expanded` for the drawers and marks the current screen with `aria-current`. The tab bar follows the WAI-ARIA tabs pattern (`tablist`, `tab`, `tabpanel`): only the active tab and its close button are reached with the Tab key, and on a narrow screen the bar scrolls to the side. Every tab stays mounted and only the active one shows, so switching keeps what was in it. The Back button is at least 44 px, and the focus goes to the title of the screen it shows. Form errors are linked to their fields with `aria-describedby` and marked with `aria-invalid`. When the screen changes, and on the access screens, the focus goes to the title, for screen reader users, as soon as the screen appears. All animations are disabled when the operating system asks for reduced motion.

## Access and session

- **Token.** `common/session.ts` keeps the access token in memory only, renews it when the page opens and when the API answers `session_expired` (AUTH-17), and tells `App.tsx` when the session is over. One renewal runs at a time, across the tabs of the browser too (Web Locks). The sign-in takes the same lock, so it is only sent after the renewal in progress and its cookie is written last (AUTH-17, AUTH-41). A renewal that succeeds after the page left the session is neither kept nor announced.
- **One person per browser** (AUTH-41). On every session that arrives (sign-in, password change and renewal), `common/session.ts` sends the `userId`, and nothing else, to the other tabs (`BroadcastChannel`). A tab with another person's session forgets its token and goes back to the sign-in screen.
- **Browsers, in the local environment.** The refresh cookie is `Secure`, and the page is served at `http://localhost:5173`: Safari does not accept such a cookie there, so a reload signs the person out. Only a Chromium browser was checked; Firefox was not. In the published system, over HTTPS, this does not apply.
- **Sign-in screen.** While nobody is signed in, the sign-in screen replaces everything. Below it, the demo notice (AUTH-13).
- **Top bar.** With someone signed in, it shows **Menu**, the theme button, the person's initials and display name, and **Sair**. The initials are the first letters of the first and last names, or the first two letters of a single name. Below 600 px the display name is read only by screen readers. Signing out with unsaved changes asks for confirmation.
- **Session ended.** If the session ends or the account is deactivated, the sign-in screen appears **over** the system without closing the tabs. If the same person signs in again, everything is where it was, including unsaved forms. If someone else signs in, the tabs are replaced by theirs (NAV-14).

## Record forms

- **Buttons follow the level** (PERM-11).
- **Users.** The registration follows USR-45 to USR-48: login suggested while the full name is typed, numbers masked while typed (CNV-21), and a question before saving without a profile (USR-22). The e-mail field is `type="text"` with `inputMode="email"`, so that the browser neither refuses nor rewrites what was typed before the API answers (USR-48). An open record shows the account status in "Acesso ao sistema"; a Reader and the Admin's record are only to be seen (USR-49 to USR-51). The Manager also deactivates, reactivates and resets the password from the open record (USR-52 to USR-54).
- **Authorship footer** on every open record (CNV-11).
- **Version.** Each tab keeps the version of the open record and sends it when saving; on a conflict it shows "Recarregar" / "Continuar aqui" (CNV-14).
- **Lists.** A list is read by `common/useList.ts` (NAV-09). The user list is paged on the server, 10 per page, with search and status filter (USR-42 to USR-44). Each tab keeps its search, filter and page: the list stays mounted, hidden, while the tab shows a record opened from it, and is read again on the way back (NAV-09).

## Differences between the prototype and the real system

The prototype follows the model decided before 2026-10-05, when access by e-mail was postponed. In every row, the real system is what counts.

| Topic | Real system | Prototype |
|---|---|---|
| Access of a new user | Temporary password set at registration, with a mandatory change at sign-in (AUTH-02, AUTH-14) | Activation link "sent" to a test inbox; the person creates the password through it |
| Forgotten password | Reset by someone with the Manager level on Usuários (AUTH-29) | "Esqueci minha senha", with a reset link in the test inbox |
| Account status | `active` or `inactive` | Also `pending`, until the activation link is used |
| Admin | Fixed password, no mandatory change (AUTH-13, AUTH-15), never locked out (AUTH-36) | Asks for a new password on first access; locked out like any account |
| E-mail | Optional (USR-07); nothing is sent | Required; "Reenviar acesso" and the test inbox depend on it |
| Identifiers | UUID v7 generated by the server; fixed GUIDs for the system records (decision 12). The front-end generates no ids and reads them from the creation response | UUID v4 generated by the simulation. The system records use `sistema-admin` and `sistema-gerenciador` |
| System records | Stored in the database (decision 16) | Defined in the simulation's code and added to queries |
| Signature | A column of the user's record, returned only with the single record (USR-36); not built yet | Stored inside the record as a *data URL* |
| Passwords | Hashed by ASP.NET Core Identity (decision 18) | SHA-256 with a random salt per user; for the demo only |
| Session | Access token in memory and refresh cookie (AUTH-17) | Session record in `localStorage` |
| Errors | Problem Details, converted to `ApiError` by the front-end's HTTP client (API-12) | `ApiError` directly |
| Data | PostgreSQL, through the API | The Claude artifact database when the page is open inside Claude, otherwise the browser's `localStorage` |
