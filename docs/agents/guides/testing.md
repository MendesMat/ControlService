# Testing guide

The strategy is in decisions 26 to 28 of the [decisions document](../../decisoes-de-arquitetura.md) (in Portuguese), and all development is test-first. Tests are the executable version of the business rules, so they are part of every change, not an extra. Each issue carries a numbered test list ([AGENTS.md](../../../AGENTS.md#tests)); **how** to write the tests, one failing test at a time, is in the [`/executar-issue` skill](../../../.claude/skills/executar-issue/SKILL.md).

## Test projects

| Project | Tests | Doubles |
|---|---|---|
| `ControlService.Domain.Tests` | Value objects, aggregates, effective access | None: the domain has no dependencies |
| `ControlService.Application.Tests` | Handlers and validators | In-memory fakes of the Application interfaces, classes of the test project (`Fakes/`); no mock library |
| `ControlService.Api.IntegrationTests` | Real HTTP calls, authentication, authorization, persistence; also unit tests of the API's own helpers, such as the `Error` → Problem Details table (`Common/ErrorResultsTests.cs`), since there is no API unit test project | `WebApplicationFactory`, Testcontainers (PostgreSQL) |
| `ControlService.ArchitectureTests` | Dependency rules between layers | None |
| `ControlService.Api.IntegrationTests`, folder `Browser/` | The main flows in a real browser, with the built front-end ([below](#browser-tests)) | Google Chrome, driven by Playwright; the same API and database |

The front-end tests are apart: Vitest and Testing Library, in `frontend/src/`, next to the component they cover. Run them from `frontend/` with `npm test`; `npm run check` also formats, lints and builds. Assert on what the person sees (role, text), not on component internals. The tests of a screen render the whole system (`App`), act with `@testing-library/user-event`, and replace `fetch` with `testing/fakeApi.ts`, which records each request. A `GET`, the search of users and the login suggestion are answered by their address (`fakeRead`, with the menu of a fictitious person from `testing/menu.ts` unless the test says otherwise); any other request takes the next prepared answer, in order. There is no mock package. A test that answers a request, or makes it fail, first waits for it to be sent, and what the screen changes a render later is checked with `waitFor`. A long form is filled by clicking each field and pasting (`actor.paste`), since typing letter by letter comes close to the time limit of a test. Opening the system sends a refresh, so every such test prepares its answer first. jsdom has no `navigator.locks`: each test file installs `testing/fakeLocks.ts` before each test. To choose a dark or narrow device, a test replaces `matchMedia` with `testing/fakeDevice.ts`; a file that does, or that changes a preference, also clears `localStorage` and `data-theme` before each test. jsdom cannot open a `<dialog>`: `testing/fakeDialog.ts`, installed for every test by `testing/setup.ts`, gives it `showModal` and `close`, returns the focus and closes with Esc; keeping the focus inside and blocking what is behind are checked in a real browser. `BroadcastChannel` needs no substitute: the one of Node delivers between instances in the same test, so a test plays the other tab by posting to a new channel.

Framework of the .NET projects: xUnit v3 on Microsoft.Testing.Platform, assertions with Shouldly. Common packages come from `tests/Directory.Build.props`; do not repeat them in each project.

To reproduce a front-end test that fails now and then because it does not wait, delay React. It schedules its work with `setImmediate`, and keeps the one that exists when it is loaded, so replace it in a setup file listed before `testing/setup.ts` in `setupFiles`, in a copy of `frontend/` outside the repository:

```ts
globalThis.setImmediate = ((task: () => void) =>
  setTimeout(task, 25)) as unknown as typeof setImmediate;
```

## Browser tests

`Browser/BrowserFixture.cs` builds the front-end with Vite into a temporary folder, starts the API on a real address with it and opens the installed Google Chrome, without a window. They need Docker, `npm ci` in `frontend/` and Chrome; without the last two they fail with a message that says which is missing.

**When to write one:** only for what jsdom and the API tests cannot prove: the parts working together in a main flow (the session cookie, two tabs of one browser) and what depends on size and position (the page scrolling sideways, something out of sight). The detailed cases of a screen stay in Vitest, and so do late answers, whose order Vitest controls.

- Each test takes a new context (`NewContextAsync`, no cookie nor preference) and creates its own people, never the Admin. The database is shared: unique names, and assert only on the records of the test.
- Wait with the assertions of Playwright (`Expect`), never with a fixed pause.
- Find elements by role and text, as the person does.
- The fixture uses the real clock: the browser would discard a cookie of `AuthApiFactory`, whose clock stands still.
- The screens usually exist already, so a new test passes at once: break the rule on purpose and see it fail.

## Commands

Run from `backend/ControlService`. `check.ps1` formats, builds and tests, printing only problems and summaries; a failing run keeps the whole output, as evidence of the Red:

```bash
powershell.exe -NoProfile -File check.ps1 -Project tests/ControlService.Domain.Tests -Filter '*Cpf*'
```

The plain commands, when you need their full output:

```bash
dotnet test --solution ControlService.slnx
```

One project:

```bash
dotnet test --project tests/ControlService.Domain.Tests
```

With coverage and reports, as in CI:

```bash
dotnet test --solution ControlService.slnx --coverage --coverage-output-format cobertura --report-xunit-trx
```

`dotnet test` uses Microsoft.Testing.Platform (enabled in `global.json`). VSTest options such as `--logger` or `--collect` do not work; use the options above. Exit code 8 means "zero tests ran".

## Writing tests

- **Name tests after the behavior**, with underscores: `Cpf_with_all_equal_digits_is_rejected`, `Denied_in_one_profile_and_editor_in_another_results_in_editor`.
- **Every behavior starts as a failing test,** and is tested in one layer only: the cheapest one that proves the rule ([AGENTS.md](../../../AGENTS.md#tests)).
- **Each test of an issue carries its ID** in a comment on the line above it (`// #10-T03`), so the owner can find it from the issue.
- **Test behavior, not implementation:** assert on outcomes through the public API. Fakes live in the test project (for example `Fakes/InMemoryUserRepository.cs`) and are reused across tests.
- Arrange, act, assert, in that order, one behavior per test. Use `[Theory]` with `[InlineData]` for tables of cases, such as valid and invalid CPFs.
- Control time with a fake `TimeProvider`; never depend on the real clock.
- Integration tests run against real containers, never the EF Core in-memory provider.
- Pass `TestContext.Current.CancellationToken` to async calls (xUnit analyzer rule).

## Mandatory cases

Effective permission: `Denied` in one profile and `Editor` in another gives `Editor`; a screen missing from a profile counts as `Denied`; the Gerenciador profile gives `Manager` on every screen, including new ones; an unknown profile id is ignored; no profiles gives `Denied` everywhere.

Account flows: an unknown login and a wrong password get the same error; a refresh token works once, and the old one stops working; a session ends after 6 hours without action; changing the password ends every session; while the password change is mandatory, every endpoint except `me`, sign-out and change-password answers 401 `password_change_required`; no password, token or cookie reaches a log.

Every endpoint, from issue #9 on: one allowed and one denied path for its minimum level; the 409 concurrency path for updates.

## API tests without a feature endpoint

- **Test-only endpoints.** To exercise the real pipeline before a feature exists, register an `IStartupFilter` in a `WebApplicationFactory` (see `Common/ErrorEndpointsFactory.cs`). The filter receives a plain `ApplicationBuilder`, not an `IEndpointRouteBuilder`: call `next(app)`, then `app.UseRouting()` and `app.UseEndpoints(...)`. Those endpoints run after `UseExceptionHandler`, so a thrown exception gets the real 500 response.
- **Executing an `IResult` without a server.** A bare `DefaultHttpContext` has no services; give it `RequestServices` built from `new ServiceCollection().AddLogging().AddProblemDetails()` and a `MemoryStream` as `Response.Body`.
- A new test project with no tests yet fails with exit code 8 ("zero tests ran"). Add the first test in the same pull request that creates the project.

## Persistence tests

Since `Program` needs a database to start, **every** `WebApplicationFactory` in `ControlService.Api.IntegrationTests` shares one PostgreSQL container: `Common/PostgresContainerFixture.cs` is an xUnit v3 **assembly fixture** (`[assembly: AssemblyFixture(...)]`), started once and stopped after the whole assembly runs. `Common/ApiFactory.cs` is the shared base every factory derives from (including `ErrorEndpointsFactory`); it wires the container's connection string as `ConnectionStrings:controlservice` and `Admin:Email` = `admin@example.com`, and forces `Development` so migrations and seeding run. This needs **Docker running locally and in CI**.

Because every factory targets the same database, test collections run **sequentially** (`xunit.runner.json`, `parallelizeTestCollections: false`): two hosts racing to seed the system records at the same time would violate `pk_users`. `Xunit.CollectionBehaviorAttribute.DisableTestParallelization` is obsolete in xunit v3; use the JSON setting instead.

- **No cleanup package.** Each test creates its own data with unique logins, e-mails and display names, so a uniqueness test violates only the index under test. Reusing a name another test already inserted (`"Ana Souza"`, `"Bruno Lima"`) fails on the wrong constraint. When a scenario needs a specific name (the concurrency-conflict message names who changed the record, `"Bruno Lima"`), get-or-create it by a query instead of inserting it again from every test.
- **The order of the test classes changes with the folder the tests run from,** so a test that depends on the order can pass on one machine and fail on CI. To reproduce it, build, copy `bin/Debug/net10.0` of the integration project to a few temporary folders outside the repository and, in each one, run the two suspect classes until one starts with the other class first: `dotnet ./ControlService.Api.IntegrationTests.dll -class <full name of the first> -class <full name of the second> -verbose`. The seed suffix (`:1`, `:7`) did not change the order. Check the fix in the folder that failed, after copying the new build over it.
- **Starting the host before mutating a fake.** `WebApplicationFactory.Services` builds and starts the host lazily on first access, which is also when migrations and seeding run. A test that sets `PersistenceApiFactory.CurrentUser` to `null` or an unknown id *before* touching `.Services` makes seeding itself fail (it also needs a signed-in "user", the Admin) instead of the save the test means to target. Access `.Services` (or open a scope) once under the default Admin first.
- `Persistence/PersistenceApiFactory.cs` replaces `ICurrentUser` and `TimeProvider` with `FakeCurrentUser` and `FixedTimeProvider`, so authorship and timestamps are asserted precisely instead of against the real clock.
- Assert database errors through `DbUpdateException.InnerException` as `Npgsql.PostgresException` (`SqlState`, `ConstraintName`). PostgreSQL reports an immediate `ON DELETE RESTRICT` violation as `23001` (`restrict_violation`), not `23503` (`foreign_key_violation`, which `NO ACTION` raises instead) — check which delete behavior a foreign key uses before asserting a code.

## Permission profile tests

- `PermissionProfiles/ProfileTestSupport` has the calls and data these tests repeat: `SignInWithLevelAsync` (a new person whose only access is one level on one screen, already signed in), `CreateProfileAsync` and `AssignProfileAsync` (write straight to the database, outside a request, so authorship is the Admin), `SendWithTokenAsync` (a method, a body and an `If-Match` sent exactly as given) and `FieldErrors`. They run on `AuthApiFactory`, like every authenticated API test.
- The database is shared, so the profile list holds the profiles of other tests: assert only on the records the test created, under names made unique with `UniqueSuffix()`. Never sign in as the Admin: it is the Manager on every screen (PERM-06), so any level check passes, and it is one row shared by the whole assembly.
- To prove that **the version alone** refuses a save, the profile has no levels and the body repeats what is stored: replacing levels touches the rows of the levels, which forces an `UPDATE` by itself and would hide a missing check (`UpdateProfileApiTests`, #10-T27).
- Saves that cross (a record changed or deleted between the read and the save, including its owned lists) are tested in `ConcurrencyPersistenceTests`, with two scopes over the same row. `SaveAfterBrunoAsync` does the arrangement: both read, Bruno Lima saves first, and it returns the result of the Admin's save through the unit of work.
- Adding a member to `IPermissionProfileRepository` or `IUserRepository` means implementing it in the in-memory fakes of `ControlService.Application.Tests/Fakes`, even when no handler test uses it yet.

## Authentication tests

- **`Auth/AuthApiFactory`** is the API with a controllable clock (`Clock`, a `FixedTimeProvider` with `Advance`), so sessions and access tokens expire when the test says. `CreateHttpsClient()` talks to `https://localhost` with cookie handling off: the refresh cookie is `Secure`, so it never comes back over `http`, and tests read `Set-Cookie` and send each session's `Cookie` header themselves (`Auth/AuthHttp.cs`).
- **`Auth/RateLimitedApiFactory`** lowers both rate limits to 2 requests. `ApiFactory` sets them to 1000 so no other test hits them.
- `ApiFactory` also wires fictitious values for `Admin:Email` and `Auth:SigningKey`. The real ones live in user secrets and never in source.
- **The Admin is one row shared by the whole test assembly**, so a test that signs in as the Admin starts and ends with `AuthTestSupport.ResetAdminAsync` (the demo password `AuthTestSupport.AdminPassword`, no mandatory change, no lockout, no sessions). A test that needs an account with a temporary password uses `CreateUserAsync` and then `RequirePasswordChangeAsync`, never the Admin. `AuthTestSupport.CreateUserAsync` creates an active user with a credential under a unique login (or the `login` and `displayName` the test asks for); `GrantAsync` and `DeactivateUserAsync` change what that user may do.
- **Any other authenticated endpoint** is stood in for by `/api/v1/test-only/protected`, mapped through `MapApiV1()` by a startup filter (that filter needs its own `UseRouting`, `UseAuthentication` and `UseAuthorization`).
- **Routes with a declared level** are test-only too, in the same `AuthApiFactory`: `users-reader`, `users-editor` and `users-manager` (the three minimum levels on Usuários) and `profiles-or-users-reader` (the exception of PERM-04), all under `/api/v1/test-only/`. A test builds its person with `AuthTestSupport.CreateUserAsync` plus `GrantAsync` (it returns the profile id, for `SetProfileLevelAsync`) and never uses the Admin, who is the Manager on every screen (PERM-06). `RequirePasswordChangeAsync` and `DeactivateUserAsync` set up the refusals of AUTH-30.
- `Auth/CapturingLoggerProvider` keeps every log line, prefixed by its level, so a test can assert that no password, token or cookie value was written. To capture below `Information`, add a filter rule for the provider (`AddFilter<CapturingLoggerProvider>(null, LogLevel.Trace)`): `SetMinimumLevel` applies only when no rule matches, and `appsettings.json` always matches with `Default: Information`.
- In `ControlService.Application.Tests`, `Auth/AuthTestBed` builds the handlers over the in-memory fakes in `Fakes/` (in-memory repositories, `FakeCredentialStore`, `InMemorySessionStore`, `FakeAccessTokenIssuer`, `FakeUnitOfWork`, `FixedTimeProvider`). Lockout counting is Identity's job, so the fake store scripts the outcome and the real counting is tested against PostgreSQL (`CredentialStoreTests`).

## User tests

- `Users/UserTestSupport` has the request body of a complete, valid user (`NewUserBody(marker)`, with fictitious data), which a test changes by key, and `FindUserAsync`, which reads the user straight from the database. The `marker` (`ProfileTestSupport.UniqueSuffix()`) goes into the login and the names, since the database is shared by the whole assembly.
- The tests sign in with `ProfileTestSupport.SignInWithLevelAsync` on the Users screen, never as the Admin, except the one that proves the Admin cannot deactivate itself.
- A rule about "today" moves `AuthApiFactory.Clock` and puts it back in a `finally`; sign in **after** moving it, or the access token is already expired.
- A test that proves nothing reaches the logs uses `CapturingLoggerProvider` and builds the API and its client with `Auth/LoggingTestSupport`, as `AuthLoggingTests` does, and first checks that the capture reaches `Debug`. When the request carries a user's record, take the values to look for from `UserTestSupport.PersonalValuesOf(body)`: it reads every field of the body, as sent and as stored, and leaves out only the values any log may contain by chance.
