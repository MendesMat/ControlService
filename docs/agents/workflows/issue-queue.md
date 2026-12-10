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

## Dependencies

The GitHub relation **"Blocked by"** is the official record:

```bash
gh issue edit <n> --add-blocked-by <m>
```

The "Dependências" section of the issue body stays, to say why, one line per issue: `- #65 — porquê`. The check reads every `#<number>` in that section as a dependency, so mention there only issues the work depends on.

An issue comes after every open issue that blocks it.

## Taking an issue without a number

| Command | Takes the first issue of the queue that is |
|---|---|
| `/levantar-issue` | in `status:survey`, or without a `status:*` label |
| `/executar-issue` | in `status:ready` or `status:changes-requested` |

`/revisar-issue` always takes a number. The other rules of [issue states](../../../AGENTS.md#issue-states) still apply to the issue taken.

## Adding an issue

`/levantar-issue` does it, after the owner approves. For a new issue it says whether the issue serves the goal of the milestone:

- **It does:** it proposes the position in the queue.
- **It does not:** it recommends leaving it in `triage` for the next milestone, unless it is maintenance that cannot wait, with the reason written here, under [Exceptions in the current milestone](#exceptions-in-the-current-milestone).

## Checking the queue

From the repository root:

```bash
powershell.exe -NoProfile -File scripts/check-issue-queue.ps1
```

`/levantar-issue` and `/executar-issue` run it before starting, and stop on `problem` or `error`. A `warning` does not stop them; they tell the owner. The messages are in English; agents report them to the owner in Brazilian Portuguese.

| Output | Exit code | When |
|---|---|---|
| `queue ok: milestone "<title>", <N> issues` | 0 | No difference; warnings, if any, come before it |
| `warning: ...` | 0 | There are issues in `triage`; an open dependency is in "Dependências" and not in "Blocked by", or the opposite |
| `problem: ...` | 1 | An open issue of the milestone is not in the queue; an issue of the queue is closed, does not exist, is not in the milestone or appears twice; there is an orphan; an issue comes before an open issue that blocks it, or is blocked by an open issue that is not in the queue |
| `error: ...` | 2 | It could not check: `gh` failed, there is not exactly one open milestone, there is no `Queue:` line, or a line after it is out of format or sequence |

## Fixing a difference

1. Propose the fix to the owner, with the reason.
2. **Wait for the approval.** Only then edit the queue, the milestone or the labels.
3. Run the check again.

**After each merge, the next check reports `problem: #<n> is in the queue but closed`.** The fix is to remove that line and number the others again.

To rewrite the description, put the whole text (goal and queue) in a file outside the repository:

```bash
gh api -X PATCH 'repos/{owner}/{repo}/milestones/<number>' -F description=@<file>
```

The other fixes are `gh issue edit <n>` with `--milestone`, `--add-label` or `--add-blocked-by`.

## Closing and opening a milestone

- **Closing is mechanical:** when no issue of the milestone is open, it is closed. Never close one with an open issue: the check does not look inside closed milestones.
- **Opening the next one is a product decision,** taken with the owner in a conversation of its own. No command does it. Until it is open, the check answers `error` and the commands stop.

## Exceptions in the current milestone

Issues of **M1: Sign-in, users and permissions** that do not serve its goal, and why they are in it:

| Issue | Reason |
|---|---|
| #82 | It changes the way the work is done |
| #85 | The pending end of a security fix: remove the version pinned by hand, now that Aspire brings a patched one |
| #90 | A security fix that cannot wait: two vulnerability alerts break the restore of the required check "Build API image", so no pull request can be merged |
