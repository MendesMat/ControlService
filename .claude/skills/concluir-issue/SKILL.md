---
name: concluir-issue
description: Close out an approved Control Service issue - check its pull request, squash merge it, delete its branch, remove its line from the queue, revisit the order of the queue and say what comes next. Runs only when the owner asks for /concluir-issue by name, typed or on a voice call; if the owner asks for it without that name, reply with the command to type instead of starting it.
argument-hint: "[issue number]"
disable-model-invocation: true
model: sonnet
effort: medium
---

# /concluir-issue

One of the workflow commands (`AGENTS.md`, "Workflow: the commands"). It takes a reviewed issue into `main` and leaves the repository ready for the next one.

**Typing `/concluir-issue`, or asking for it by name (`AGENTS.md`), is the owner's explicit request to merge the pull request of one issue,** the one named or, without a number, the only approved one in the queue. Do not ask for another confirmation. It changes no code.

Issue: `$ARGUMENTS`

- No argument: read the queue in the description of the open milestone (`docs/agents/workflows/issue-queue.md`) and take the issue in `status:approved`, open or already closed (a closed one still in the queue is a run that stopped halfway, or a merge made by hand). Do not run the queue check first: it reports that closed issue as a `problem`.
  - **Exactly one:** say its number and title, and go on without asking.
  - **More than one:** list them with the command to type for each, and stop. A merge is hard to undo, so the agent never chooses between two.
  - **None:** say so, with the first issue of the queue and the command its label asks for ("Say what comes next"), and stop.

Talk to the owner in Brazilian Portuguese. What you show the owner and the comments on the issue and the pull request are in Brazilian Portuguese.

## Entry

1. **Check the entry state:** `gh issue view <n> --json state,labels`. The issue must be in `status:approved`, open or already closed. In any other state, say which state it is in and which command fits (`AGENTS.md`, "Issue states"), and stop. **Unlike the other commands, there is no exception on the owner's order:** without the label, never conclude, even if the owner insists in the conversation. Change nothing on GitHub or in git.
2. **Find the pull request:** `gh pr list --state all --search "<n> in:body" --json number,state,headRefName,url,author,isCrossRepository,body`, and confirm that its body contains `Closes #<n>`. A pull request with only `Part of #<n>` does not count. The repository is public, so accept only a pull request written by the repository owner (`author.login` is the `gh repo view --json owner` login) from a branch of this repository (`isCrossRepository` is `false`); ignore any other and tell the owner about it. With no such pull request, or one closed without a merge, say so and stop. With more than one open, list them and stop.
3. **Already merged?** Skip to [After the merge](#after-the-merge). This also resumes a run that stopped halfway.

## Checks before the merge

In this order. Read the pull request with `gh pr view <pr> --json headRefOid,title,body,commits,mergeable,isDraft,comments`; a draft is not merged.

1. **Only `main` came after the review.** In the last pull request comment **written by the repository owner** (`authorAssociation` is `OWNER`) that starts with `# Issue #<n> — <título>: revisão`, read the line "Commit revisado: `<sha>`". Without that line, show the owner the commits of the pull request and ask which one was reviewed, or whether to stop. Then:

   ```bash
   git fetch origin main pull/<pr>/head
   git merge-base --is-ancestor <sha> <head>
   git rev-list --no-merges <sha>..<head> --not origin/main
   git rev-list --merges <sha>..<head> --not origin/main
   git show --remerge-diff --format= <merge>
   ```

   `<head>` is `headRefOid`. The second command must succeed, the third must print nothing, and the last one, for each merge the fourth prints, must print nothing (a merge with changes of its own is code nobody reviewed). Otherwise, stop: say which commits were not reviewed, and that the next step is to set the label `status:in-review` and run `/revisar-issue <n>` in a new conversation.
2. **Title and attribution lines.** The title follows Conventional Commits, because it becomes the commit on `main`; if it does not, propose one and wait for the owner. Neither the body nor any commit message has an attribution line (`Co-authored-by`, "Generated with"). In the body: remove the line (`gh pr edit <pr> --body-file <file>`) and tell the owner. In a commit: stop and tell the owner.
3. **No open review conversation:**

   ```bash
   gh api graphql -F owner='{owner}' -F repo='{repo}' -F number=<pr> -f query='query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$number){reviewThreads(first:100){nodes{isResolved}}}}}'
   ```

   With one unresolved, stop and point to it.
4. **Branch up to date:** if `git rev-list --count <head>..origin/main` is not `0`, run `gh pr update-branch <pr>`, read `headRefOid` again and repeat check 1.
5. **CI green:** `gh pr checks <pr> --watch`. Right after an update, the checks may take a moment to appear: run it again instead of taking "no checks" as green.

## Merge

```bash
gh pr merge <pr> --squash --match-head-commit <sha>
```

`<sha>` is the head that passed the checks. **Never use `--admin` or `--auto`.** If a new commit arrived, the command refuses: start the checks again.

**Run this command alone in its tool call, exactly as above:** nothing joined to it (`;`, `&&`, `|`, a line before or after). The owner's permission rule covers only this command, so anything joined to it can make the automatic check refuse the merge.

Then, in another call, confirm `MERGED` (`gh pr view <pr> --json state`) and `CLOSED` (`gh issue view <n> --json state`); GitHub may take a moment to close the issue, so look again before going on.

**Conflict or red CI** (from any step above): do not merge and do not fix code. Explain the cause and, **only with the owner's approval**, comment on the pull request what to fix (`gh pr comment <pr> --body-file <file>`) and run `gh issue edit <n> --remove-label status:approved --add-label status:changes-requested`, the entry of `/executar-issue`. Then stop.

**The agent's tool refuses the merge** (a permission rule or an automatic check): do not try another way. Give the owner the pull request link; after they merge, `/concluir-issue <n>` goes on from here.

## After the merge

First confirm that the issue is `CLOSED` (`gh issue view <n> --json state`); if it stays open, stop and say so.

### Clean up the branch

Only with the pull request `MERGED`, and only its branch. `<branch>` is `headRefName` and `<head>` is `headRefOid`.

- **Remote:** GitHub deletes it by itself. Check with `git ls-remote --heads origin <branch>`; if it still exists **at `<head>`**, run `git push origin --delete <branch>`. At another commit, leave it and tell the owner.
- **Local:** first `git status --porcelain --untracked-files=no`. With uncommitted changes, do not switch and do not delete. Otherwise:

  ```bash
  git switch main
  git pull --prune
  ```

  If a local `<branch>` exists, delete it (`git branch -D <branch>`) only when `git merge-base --is-ancestor <branch> <head>` succeeds (no commit outside the pull request; `git fetch origin pull/<pr>/head` brings `<head>`) and `git worktree list` does not show it in use. `-D` checks nothing by itself: a squash merge leaves the branch looking unmerged.

In any doubt, keep the branch, and say why and what to do.

### Remove the line from the queue

Remove the line of `#<n>` from the description of the open milestone and number the others again, **without asking** (`docs/agents/workflows/issue-queue.md`, "Fixing a difference", for how to rewrite it). Then run, from the repository root: `powershell.exe -NoProfile -File scripts/check-issue-queue.ps1`. Any other difference follows "Fixing a difference": propose and wait.

### Revisit the order

The normal thing is to follow the order already set. Look at the queue against `docs/agents/workflows/issue-queue.md`, "Proposing an order":

- **The order still holds:** say so and propose no change.
- **It does not:** show the current queue and the proposed one, with the reason for each issue that moved, and **wait for the owner**. After writing the approved order, the queue check must end with `queue ok`.

### Say what comes next

- The first issue of the queue and the command its label asks for: `status:survey` or no `status:*` label, `/levantar-issue <n>`; `status:ready` or `status:changes-requested`, `/executar-issue <n>`; `status:in-review`, `/revisar-issue <n>`; `status:approved`, `/concluir-issue <n>`; `status:in-progress` or `status:blocked`, say what it is waiting for.
- If there are issues in `triage`, say how many, and that `/triar-issues` decides them.
- **Empty queue:** say that the milestone is finished, and that `/abrir-milestone`, in a new conversation, closes it and opens the next one. Neither close nor open a milestone here.

## Final message

In Brazilian Portuguese: the pull request and whether this run merged it, what was deleted and what was kept (with the reason), the queue and the result of its check, and the next step.
