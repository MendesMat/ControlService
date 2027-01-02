# Workflow: the issue queue

The order of the work is written in one place: the description of the open milestone. `scripts/check-issue-queue.ps1` compares it with GitHub, so a forgotten issue shows up before the next command starts.

## The queue

Below the goal of the milestone, a line with only `Queue:`, then one issue per line, numbered 1, 2, 3... in execution order:

```
Queue:
1. #65 — Personal fields in the registration log test
2. #60 — Update a user's record
```

Nothing else comes after `Queue:`. The check reads `<position>. #<issue>` at the start of each line; the title after it is for people.

- **One open milestone at a time.**
- **One queue.** Documentation and maintenance go into the queue of the current milestone too; the labels show the type of each issue.
- **Every open issue of the milestone is in the queue,** and only open issues are.

## Outside the queue

An open issue without a milestone has one of two labels:

| Label | Means |
|---|---|
| `triage` | Waits for the owner to prioritize it. **An issue created outside `/levantar-issue` is born with this label and without a milestone** |
| `postponed` | Postponed on purpose |

An open issue without a milestone, without `triage` and without `postponed` is an **orphan**: nobody would ever reach it.

**`/triar-issues`** decides where each `triage` issue goes, with the owner: prioritize it (milestone, queue line and `status:survey`), leave it in `triage`, postpone it, or close it as solved, duplicate or not planned ([the skill](../../../.claude/skills/triar-issues/SKILL.md)). `/levantar-issue <n>` still accepts a `triage` issue directly, for the owner who wants to skip the triage.

## Recording an out-of-scope finding

A problem a command sees outside the scope of its issue is recorded on GitHub, not only mentioned in a report. The agent records it without asking: the owner decides its destination in `/triar-issues`.

1. **Only a problem with a real consequence becomes an issue,** one whose "Por que importa" can be filled in. A style preference without a basis in `docs/` does not.
2. **Look for a similar issue first,** among the open ones and among the ones closed as not planned:

   ```bash
   gh issue list --state open --search "<terms>"
   gh issue list --state closed --search '<terms> reason:"not planned"'
   ```

   In Windows PowerShell 5.1, escape the inner quotes, which it mangles otherwise ([local environment](../guides/local-environment.md#windows-powershell-51-pitfalls)): `--search '<terms> reason:\"not planned\"'`. In Git Bash, use the command above as it is.

3. **No similar issue:** create one from the "Finding" template ([`.github/ISSUE_TEMPLATE/finding.md`](../../../.github/ISSUE_TEMPLATE/finding.md)), with the title in English, without a milestone and without a `status:*` label:

   ```bash
   gh issue create --title "<title in English>" --body-file <file> --label triage
   ```

   Fill in the "Dependências" section of the template, and record the "Blocked by" relations if there are any ([Dependencies](#dependencies)).

4. **A similar open issue:** comment on it where the problem appeared again: `gh issue comment <m> --body-file <file>`.
5. **A similar issue closed as not planned:** neither create nor comment; the owner already discarded the problem. Only cite its number in the report.
6. **The body follows "Security and privacy"** of [AGENTS.md](../../../AGENTS.md#security-and-privacy): no personal data, passwords, tokens or connection strings.

Each command's report lists every out-of-scope problem with the number of the issue created, commented on or already discarded.

## Dependencies

**Every issue is created with its dependencies recorded**, in any milestone or outside one, drafts and findings included. `/levantar-issue` confirms or corrects them later. Record only the direct ones: the indirect ones follow from the chain.

The GitHub relation **"Blocked by"** is the official record:

```bash
gh issue edit <n> --add-blocked-by <m>
```

The "Dependências" section of the issue body says why, one line per issue: `- #65 — porquê`. With no open issue to depend on, it says `- Nenhuma issue aberta.`, which shows that someone checked. The check reads every `#<number>` in that section as a dependency, so mention there only issues the work depends on.

An issue comes after every open issue that blocks it.

## Taking an issue without a number

| Command | Takes the first issue of the queue that is |
|---|---|
| `/levantar-issue` | in `status:survey`, or without a `status:*` label |
| `/executar-issue` | in `status:ready` or `status:changes-requested` |

`/concluir-issue` takes the issue of the queue in `status:approved`, open or already closed, **only when there is exactly one**. With more than one it lists them and stops, because a merge is hard to undo. `/revisar-issue` takes the open issue in `status:in-review`; with more than one it lists them and asks which, because a review changes no code. The other rules of [issue states](../../../AGENTS.md#issue-states) still apply to the issue taken.

## Adding an issue

`/levantar-issue` does it, after the owner approves. For a new issue it says whether the issue serves the goal of the milestone:

- **It does:** it proposes the position in the queue.
- **It does not:** it recommends leaving it in `triage` for the next milestone, unless it is maintenance that cannot wait, with the reason written here, under [Exceptions in the current milestone](#exceptions-in-the-current-milestone).

## Proposing an order

`/abrir-milestone`, `/triar-issues` and `/concluir-issue` follow these criteria, in this order:

1. Dependencies come before the issues that depend on them.
2. What blocks other merges, or is a security flaw.
3. Work already started.
4. What serves the goal of the milestone.
5. On a tie, the current order.

The current order is the default: propose a change only when a criterion asks for it, show the current queue and the proposed one with the reason for each issue that moved, and write nothing before the owner approves.

## Checking the queue

From the repository root:

```bash
powershell.exe -NoProfile -File scripts/check-issue-queue.ps1
```

`/levantar-issue`, `/executar-issue` and `/triar-issues` run it before starting, and stop on `problem` or `error`; `/concluir-issue` runs it after removing the line of the issue it concluded, and `/abrir-milestone` after writing the new queue. A `warning` does not stop them; they tell the owner. The messages are in English; agents report them to the owner in Brazilian Portuguese.

| Output | Exit code | When |
|---|---|---|
| `queue ok: milestone "<title>", <N> issues` | 0 | No difference; warnings, if any, come before it |
| `warning: ...` | 0 | There are issues in `triage`; an open issue has no "Dependências" section; an open dependency is in "Dependências" and not in "Blocked by", or the opposite |
| `problem: ...` | 1 | An open issue of the milestone is not in the queue; an issue of the queue is closed, does not exist, is not in the milestone or appears twice; there is an orphan; an issue comes before an open issue that blocks it, or is blocked by an open issue that is not in the queue |
| `error: ...` | 2 | It could not check: `gh` failed, there is not exactly one open milestone, there is no `Queue:` line, or a line after it is out of format or sequence |

## Fixing a difference

1. Propose the fix to the owner, with the reason.
2. **Wait for the approval.** Only then edit the queue, the milestone or the labels.
3. Run the check again.

**After each merge, the check reports `problem: #<n> is in the queue but closed`** until the line is removed and the others numbered again. **Exception to step 2:** `/concluir-issue <n>` removes the line of the issue it concluded without asking.

To rewrite the description, put the whole text (goal and queue) in a file outside the repository:

```bash
gh api -X PATCH 'repos/{owner}/{repo}/milestones/<number>' -F description=@<file>
```

The other fixes are `gh issue edit <n>` with `--milestone`, `--add-label` or `--add-blocked-by`.

## Closing and opening a milestone

**`/abrir-milestone`** does both, in a conversation of its own ([the skill](../../../.claude/skills/abrir-milestone/SKILL.md)).

- **Closing is mechanical:** when no issue of the milestone is open, it is closed. Never close one with an open issue: the check does not look inside closed milestones.
- **Opening the next one is a product decision:** the owner decides the goal, the screens, the issues and the order, and nothing is created before that. Until the new queue is written, the check answers `error` and the other commands stop.

## Exceptions in the current milestone

Issues of **M2: Front-end connected to the API** that do not serve its goal, and why they are in it:

| Issue | Reason |
|---|---|
| #154 | Maintenance that cannot wait: a test that depends on the order can turn CI red on a pull request with no defect, which blocks the merge |
| #191 | Maintenance that cannot wait: a test that checks the focus without waiting for it fails now and then, and can block the merge of a pull request with no defect |
| #161 | Maintenance that cannot wait: Aspire 13.6 is out of support, and issue 141 may change the same AppHost |
| #206 | Maintenance that cannot wait: older front-end tests that do not wait, or come close to the time limit, can turn CI red on a pull request with no defect, which blocks the merge |
