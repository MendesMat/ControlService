---
name: triar-issues
description: Triage the Control Service issues labeled triage - for each one, check on main whether the problem still exists, look for a duplicate and check whether it serves the goal of the open milestone, recommend a destination to the owner and, after the approval, apply it (prioritize into the queue, leave in triage, postpone, or close as solved, duplicate or not planned). Runs only when the owner asks for /triar-issues by name, typed or on a voice call; if the owner asks for it without that name, or the queue check warns about issues waiting for triage, reply with the command to type instead of starting it.
argument-hint: "[issue numbers, optional]"
disable-model-invocation: true
model: opus
effort: medium
---

# /triar-issues

One of the workflow commands (`AGENTS.md`, "Workflow: the commands"). `/levantar-issue`, `/executar-issue` and `/revisar-issue` record out-of-scope problems as `triage` issues (`docs/agents/workflows/issue-queue.md`, "Recording an out-of-scope finding"); this one lets the owner decide where each one goes, from the agent's recommendation.

Issues: `$ARGUMENTS`

Talk to the owner in Brazilian Portuguese. What you show the owner and the comments on the issues are in Brazilian Portuguese.

## Input

- **No argument:** every open issue with the `triage` label: `gh issue list --state open --label triage --json number,title`.
- **Numbers** (`/triar-issues 90 91`): only those. Each one must be open and have the `triage` label (`gh issue view <n> --json state,labels`); for one that does not, say which state it is in and leave it out.
- **No issue left:** say that there is nothing to triage, and stop. Change no label, milestone or queue.

## Before starting

**Check the queue**, from the repository root: `powershell.exe -NoProfile -File scripts/check-issue-queue.ps1`. On `problem` or `error`, stop: report it, propose the fix with the reason and wait for the owner (`docs/agents/workflows/issue-queue.md`, "Fixing a difference"). On `warning`, tell the owner and go on.

The one-issue-at-a-time rule is not checked: the triage puts no work outside `main`.

## Steps

1. **Bring the updated `main`** without leaving the current branch: `git fetch --prune`. Read the code of `origin/main` with `git show origin/main:<path>` and `git grep -n <term> origin/main`.
2. **For each issue:**
   - read it and its comments: `gh issue view <n> --comments`;
   - check on `main` whether the problem still exists: open the file and the line it cites, or follow its steps;
   - look for a duplicate, as in the recording procedure, among the open issues and the ones closed as not planned;
   - check whether it serves the goal of the open milestone (`gh api 'repos/{owner}/{repo}/milestones?state=open'`), as in `docs/agents/workflows/issue-queue.md`, "Adding an issue".
3. **Present to the owner and wait.** One table: the issue, the problem in one sentence, and the recommended destination with the reason. For "Priorizar", also the proposed position in the queue, following `docs/agents/workflows/issue-queue.md`, "Proposing an order". When prioritizing changes the priority of other issues, present the whole queue, current and proposed, with the reason for each change; otherwise propose only the position. The destinations:

   | Destino | What the command does after the approval |
   |---|---|
   | Priorizar | Removes `triage`, sets the open milestone, writes the queue line at the approved position (or the approved order) and adds `status:survey`. `/levantar-issue` rewrites the body afterwards |
   | Deixar em `triage` | Nothing: it waits for the next milestone |
   | Adiar | Replaces `triage` with `postponed` |
   | Fechar como resolvida | `gh issue close <n> --reason completed`, when the problem no longer exists on `main` |
   | Fechar como duplicata | `gh issue close <n> --reason duplicate --duplicate-of <m>` |
   | Descartar | `gh issue close <n> --reason "not planned"` |

   The owner may answer only some of them: whatever they do not decide stays in `triage`. The destinations and the order are approved separately; if the owner changes a destination, redo the order and present it again before writing it.
4. **After the approval, apply each destination the owner decided:**
   - first, except for "Deixar em `triage`", a short comment on the issue with the owner's decision and the reason: `gh issue comment <n> --body-file <file>`;
   - "Priorizar": `gh issue edit <n> --remove-label triage --add-label status:survey --milestone "<open milestone>"`, then the queue line at the approved position (or the whole approved order), numbering the lines after it again (`docs/agents/workflows/issue-queue.md`, "Fixing a difference", for how to rewrite the description). An issue that does not serve the goal of the milestone needs its reason in "Exceptions in the current milestone", in the same document; this command opens no pull request, so say so in the comment on the issue and in the summary: it is an exception to the goal of the milestone, and its reason enters "Exceptions in the current milestone" through the pull request of that issue (`/levantar-issue` reads the comments in its step 1);
   - "Adiar": `gh issue edit <n> --remove-label triage --add-label postponed`;
   - the three closings: the `gh issue close` of the table.
5. **Run the queue check again:** it must end with `queue ok`. If it does not, report the difference and propose the fix, as in "Before starting".
6. **Deliver the summary** in the conversation: each issue with its destination, and for "Priorizar" its position in the queue. Then stop. A prioritized issue goes next through `/levantar-issue <n>`, in a new conversation.

## Rules

- Change no label, milestone, queue or issue state before the owner approves its destination, and move no other issue of the queue before they approve the new order. The comments of step 4 and the destinations approved are part of the normal flow (`docs/agents/guides/communication.md`).
- Write no code and open no pull request in this command.
- Never close an issue as solved without having checked on `main` that the problem is gone.
- `/levantar-issue <n>` still accepts a `triage` issue directly, for the owner who wants to skip the triage.
