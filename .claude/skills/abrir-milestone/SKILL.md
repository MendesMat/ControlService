---
name: abrir-milestone
description: Open the next Control Service milestone with the owner - close the finished one, agree on the goal, what will be demonstrable at the end and which screens enter, cut the work into draft issues with their dependencies and order and, after the owner approves, create the milestone, the issues and the queue on GitHub. Runs only when the owner asks for /abrir-milestone by name, typed or on a voice call; if the owner asks for it without that name, or the queue is empty, reply with the command to type instead of starting it.
argument-hint: "[what the milestone is about, optional]"
disable-model-invocation: true
model: opus
effort: high
---

# /abrir-milestone

One of the workflow commands (`AGENTS.md`, "Workflow: the commands"). It runs once per milestone, before the first `/levantar-issue`. The result is a milestone whose goal the owner chose, with a queue of **draft** issues that `/levantar-issue` can take one at a time.

Subject: `$ARGUMENTS`

Talk to the owner in Brazilian Portuguese. The issue bodies are in Brazilian Portuguese; the titles, and the title and goal of the milestone, are in English.

## Before starting

1. **Look at the open milestone:** `gh api 'repos/{owner}/{repo}/milestones?state=open'` and `gh issue list --state open --milestone "<title>" --json number,title,labels`.
   - **No milestone is open:** go on.
   - **It has no `Queue:` line in its description:** an earlier run of this command stopped halfway, because the queue is the last thing it writes. Tell the owner which issues already exist, compare them with the plan and create only what is missing.
   - **It has a queue and an open issue:** list what is left and stop. Two milestones are never open at the same time.
   - **It has a queue and no open issue:** go on. It is closed in step 5, with the owner's approval.
2. **Do not run the queue check here:** with no open milestone it answers `error`, which is expected at this point.

## Steps

1. **Read** the updated `main` (`git fetch --prune`, then `git show origin/main:<path>`):
   - the roadmap in `README.md`; `docs/product/overview.md` (the screens and what is not specified yet); `docs/product/open-questions.md`; the feature documents the subject touches; the scope decisions in `AGENTS.md`;
   - the milestone that ended: its goal, and "Exceptions in the current milestone" in `docs/agents/workflows/issue-queue.md`;
   - the candidates: every open issue in `triage` or `postponed`, with its comments. Check on `main` that the problem of a `triage` issue still exists;
   - the open security alerts: `gh api 'repos/{owner}/{repo}/code-scanning/alerts?state=open'`. One without an issue enters as a candidate.

   Then load the installed skills that `docs/agents/guides/skills.md` lists for this command, "Which skills each command loads".
2. **Agree on the goal with the owner**, in business terms and a few questions at a time, each with your recommendation:
   - the goal, in one sentence;
   - what the owner will be able to show at the end, as a short walk through the system. This is what tells whether the milestone is finished;
   - which screens enter, what each one is for and what each one needs from another;
   - what stays out, and where it goes;
   - which `triage` and `postponed` issues enter. The others stay as they are.

   Stop at what is needed to cut the work. Fields, validations, messages and tests belong to `/levantar-issue`.
3. **Cut the work into draft issues:**
   - each issue fits one pull request and ends in something that can be checked;
   - a screen is delivered with its back-end and its front-end (`AGENTS.md`, "Scope decisions"). When it is too large, cut it by operation, such as "list and create" and then "change and deactivate", not by layer;
   - **a screen without a document in `docs/product/features/` starts with an issue that only writes it**, from `docs/product/features/template.md`. That issue blocks the ones that build the screen;
   - the first issue of the queue also updates what names the current milestone: the roadmap in `README.md`, the mentions in `AGENTS.md` and `docs/`, and "Exceptions in the current milestone", which starts again empty;
   - **record the direct dependencies of every issue, with the reason** (`docs/agents/workflows/issue-queue.md`, "Dependencies"). An issue without any says so;
   - order them by `docs/agents/workflows/issue-queue.md`, "Proposing an order".
4. **Present to the owner and wait:**
   - the title and the goal of the milestone, what it demonstrates and what stays out;
   - one table in queue order: a provisional number (`1`, `2`, `3`: the GitHub ones do not exist yet), the title, what it delivers, the issues that block it and why;
   - the decisions left for each survey, and any technical decision that affects more than one issue, in the six points;
   - the body of each draft, in the template below;
   - the milestone that will be closed.

   If the owner changes an issue, redo the dependencies and the order and present the table again.
5. **After the approval, write it, in this order:**
   1. close the finished milestone: `gh api -X PATCH 'repos/{owner}/{repo}/milestones/<number>' -f state=closed`;
   2. create the new one, with the goal as description: `gh api -X POST 'repos/{owner}/{repo}/milestones' -f title="M<k>: <goal in English>" -F description=@<file>`;
   3. create the issues **in queue order**, so that the blockers of each one already have a number. Replace the provisional numbers in the body with the real ones: `gh issue create --title "<title>" --body-file <file> --milestone "<milestone>" --label status:survey --label <enhancement or documentation> --blocked-by <m>,<m>` (leave `--blocked-by` out when there is none);
   4. bring in the existing issues the owner chose: `gh issue edit <n> --milestone "<milestone>" --remove-label <triage or postponed> --add-label status:survey --add-blocked-by <m>`, with the "Dependências" section in the body;
   5. write the queue in the description of the milestone (`docs/agents/workflows/issue-queue.md`, "The queue" and "Fixing a difference").
6. **Check:** `powershell.exe -NoProfile -File scripts/check-issue-queue.ps1`, from the repository root, must end with `queue ok` and without any warning about dependencies. Compare the "Blocked by" relations on GitHub with the approved table too: `gh issue list --state open --milestone "<milestone>" --json number,blockedBy`.
7. **Final message:** the link to the milestone, the table with the real numbers, the result of the check and the next step, `/levantar-issue <first of the queue>`, in a new conversation. Then stop.

**If the owner stops before approving**, nothing was written on GitHub. Give a summary of what was already decided and what is open, for the owner to paste after `/abrir-milestone` in the next conversation.

## Draft issue template

The title is in English, short and imperative. `/levantar-issue` rewrites the body later.

```markdown
> Rascunho criado ao abrir o M<k>. O `/levantar-issue` define o escopo final, os riscos, os testes e os critérios de aceite.

## Contexto

<2 a 4 frases: o que falta hoje, para quem, e por que nesta posição da fila.>

## Escopo

- <o que a issue entrega, com o ID da regra quando ela já existe>

## Fora do escopo

- <item> — <issue #N ou "decisão futura">

## Dependências

- #<m> — <porquê, também registrada em "Blocked by">

## A decidir no levantamento

- <pergunta que o dono responde no levantamento>

## Documentos

<os documentos que o levantamento precisa ler>
```

With no dependency, the section says `- Nenhuma issue aberta.` Leave "A decidir no levantamento" out when there is nothing to decide.

## Rules

- Write nothing on GitHub before the owner approves the goal, the issues, the dependencies and the order.
- Survey no issue here: no test list, no acceptance criteria. The survey depends on the code of the issues that come before.
- Never invent a business rule or a screen: ask. What the owner leaves undecided goes to "A decidir no levantamento".
- Write no code and open no pull request in this command. Documents change through the issues.
- Never close a milestone with an open issue.
