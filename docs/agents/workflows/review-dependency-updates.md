# Workflow: review dependency updates

Dependabot opens pull requests every Monday for NuGet packages (grouped as `aspire`, `opentelemetry`, `microsoft`, `npgsql` and `testing`), npm packages of `frontend/` (grouped as `react`, `testing` and `tooling`; `@types/node` stays on version 24, the Node.js the project uses), GitHub Actions and the Docker images (.NET and Node.js). It also opens security updates at any time when a vulnerability is published. Configuration: `.github/dependabot.yml`.

## Steps

1. List them:

   ```bash
   gh pr list --author app/dependabot
   ```

2. For each pull request, read the version change and check whether it is a patch, minor or **major** update:

   ```bash
   gh pr view <number>
   ```

3. Check CI:

   ```bash
   gh pr checks <number>
   ```

4. Classify it for the owner:

   | Situation | Recommendation |
   |---|---|
   | Security update, CI green | Merge soon; say which vulnerability it fixes |
   | Patch or minor, CI green | Safe to merge |
   | Major version, or a package that changed its license | Read the release notes and the license; summarize breaking changes and whether a decision in the [decisions document](../../decisoes-de-arquitetura.md) is affected before recommending |
   | CI red | Investigate the failure on the Dependabot branch; propose a fix in a separate pull request if code must change |

5. Report to the owner in Portuguese, one line per pull request, with your recommendation. **Merge only the pull requests the owner explicitly approves:**

   ```bash
   gh pr merge <number> --squash
   ```

6. When several are approved, merge them **one at a time**. The ruleset requires an up-to-date branch, so after each merge the others become `BEHIND` (or `DIRTY`, when they change nearby lines of `Directory.Packages.props`). Before each merge, update the next one and wait for CI:

   ```bash
   gh pr update-branch <number> --rebase
   gh pr checks <number> --watch
   ```

   If `update-branch` fails because of a conflict, comment `@dependabot rebase` on the pull request and wait for Dependabot to push the new version.

## Rules

- Never pin a package to an older version or ignore an update without telling the owner why.
- A license change to a commercial model (as happened with MediatR, AutoMapper and FluentAssertions) is a blocker: do not merge; raise it with the owner.
- If `global.json` or the .NET SDK major version changes, treat it as a decision (decision 1) and ask the owner.
- The project stays on .NET 10, the LTS version (decision 1), so `.github/dependabot.yml` ignores major versions of the packages and images that follow .NET. If a pull request still moves one of them to version 11, recommend closing it, even with CI green, and adding the missing name to the `ignore` list. The same file ignores major versions of the `node` image, because the project uses Node.js 24. Moving to another version means changing the image, `package.json` and `@types/node` together.
- If every pull request and `main` fail at once with `NU1902`/`NU1903` on restore, a vulnerability was just published for a package, often a transitive one. The pull requests are not the cause: fix it first in a separate pull request, as decision 30 describes, then merge the others.
