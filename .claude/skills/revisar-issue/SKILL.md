---
name: revisar-issue
description: Review the implementation of a Control Service issue before the merge - compare the pull request with the issue, the acceptance criteria, the numbered tests, the business rules and the project decisions, and report the problems by severity, explained for a junior developer, as a pull request comment. It changes no code. Runs only when the owner asks for /revisar-issue by name, typed or on a voice call, preferably in a new conversation; if the owner asks for it without that name, reply with the command to type instead of starting it.
argument-hint: "[issue number]"
disable-model-invocation: true
model: opus
effort: high
---

# /revisar-issue

One of the workflow commands (`AGENTS.md`, "Workflow: the commands"). It works best in a **new conversation**: whoever wrote the code tends to defend it.

**The review only reports.** It changes no code, makes no commit and pushes nothing. The fixes the owner chooses are made by `/executar-issue`, in re-execution, in a new conversation, and then reviewed again. Recording an out-of-scope finding as a GitHub issue (below) does not change this rule.

Issue: `$ARGUMENTS`

- No argument: take the open issue in `status:in-review` (`gh issue list --state open --label status:in-review --json number,title`).
  - **Exactly one:** say its number and title, and go on without asking.
  - **More than one:** list them and ask the owner which one to review.
  - **None:** say so and stop. A pull request that is already merged is reviewed only with the number of its issue.

Talk to the owner in Brazilian Portuguese. The review report is written in Brazilian Portuguese, from the template below.

## Steps

1. **Read the issue** (`gh issue view <n> --comments`) and find the pull request that closes it (`gh pr list --state all --search "<n> in:body"`; confirm the `Closes #<n>`). Without a pull request, stop and say so. If the pull request is already merged, say so in the first line of the report and review `main` at the merge commit: in step 4, update `main` instead of checking out the pull request.
2. **Check the entry state** (`AGENTS.md`, "Issue states"): the issue must be in `status:in-review`. Note the current `status:*` label: the label change in step 8 removes it (`<current>`). In any other state, say which state it is in and which command fits, and stop; go on only on the owner's explicit order in the conversation, recorded first in a comment on the issue (`gh issue comment <n> --body-file <file>`). A pull request that is already merged is reviewed whatever the label.
3. **Read the pull request:** `gh pr view <pr> --comments`, `gh pr diff <pr>` and the CI status. The comments hold the execution report and any earlier review.
4. **Read the documents** the issue cites. The review is against the written rule, not against a memory of it.
5. **Bring the code:** `gh pr checkout <pr>`, note the commit under review (`git rev-parse HEAD`; for a merged pull request, its `headRefOid`), then run `powershell.exe -NoProfile -File check.ps1` in `backend/ControlService` and, when the pull request changes `frontend/`, `npm ci` and `npm run check` in `frontend/`.
6. **Check** the two lists below. First, load the installed skills that `docs/agents/guides/skills.md` lists for this command, "Which skills each command loads". A problem outside the scope of the issue is not a finding: record it as a `triage` issue, without asking (`docs/agents/workflows/issue-queue.md`, "Recording an out-of-scope finding"), and list it in "Fora do escopo" of the report.
7. **Publish the report** on the pull request: write it to a file outside the repository and run `gh pr comment <pr> --body-file <file>`.
8. **Mark the issue** from the verdict: "Pode ir para a main" → `gh issue edit <n> --remove-label <current> --add-label status:approved`; "Corrigir antes do merge" → `--add-label status:changes-requested` instead. For a pull request already merged, change no label.
9. **Deliver the report** in the conversation, with the link to the comment and the new label, and stop. The next step goes in the last line of the report:
   - `status:approved`: `/concluir-issue <n>`, which merges and closes out the issue. To apply some findings before the merge, the owner says which, changes the label to `status:changes-requested` and runs `/executar-issue <n>` in a new conversation.
   - `status:changes-requested`: the owner says which findings to apply, in a pull request comment or in the next conversation, and runs `/executar-issue <n>` in a new conversation.
   - pull request already merged: the findings the owner chooses become a new issue, through `/levantar-issue`.

## What to check

- **Requirements:** the code does what each item of Escopo asks, and nothing beyond it.
- **Acceptance criteria:** one by one, met or not.
- **Tests:** each ID of the issue has a method with the comment `// #<n>-Txx`, and the test **asserts the expected result of the issue**, not only "no error". Check that what the execution report said is true.
- **Business rules:** the behavior matches the rule cited, including the error cases. Messages equal the ones in the document, character by character.
- **Bugs:** null and empty values, limits, the order of the checks, concurrency, the error path of each call.
- **Security:** the permission declared on each endpoint, personal data or passwords in logs and responses, unvalidated input, information that reveals whether a login exists. Security alerts of the pull request: `gh api 'repos/{owner}/{repo}/code-scanning/alerts?state=open&ref=refs/pull/<pr>/merge'`, compared with the ones already on `main` (the same command without `ref`).
- **Architecture:** a dependency in the wrong direction between layers, a business rule outside the domain, a departure from the pattern of the neighboring feature without a reason.
- **Needless complexity:** an abstraction, interface, layer or pattern the issue did not ask for and that `AGENTS.md` ("Proportionality") does not justify.
- **Duplication** and **maintenance:** repeated code, misleading names, comments that point to something the reader cannot open.
- **Code and documentation:** mismatches. When the document may be the wrong side, ask; never adjust `docs/` silently.
- **Delivery:** the commit identity, no attribution lines, one pull request per issue.

A more sophisticated solution is not better for being more sophisticated.

### Recurring errors

Kinds of error found in more than one earlier pull request. Look for each one that applies:

- **A late answer.** A request started by one person, or in one tab, is answered after someone else signed in, or after the tab changed. It must not sign anyone out, show a notice in the wrong place or change what is on screen.
- **The page scrolls sideways.** At 375 pixels wide, with a long name without spaces and with many tabs open, only the element itself may scroll.
- **A test that stays green without the rule.** In the local copy, break the rule on purpose, see the test fail and restore the code (`git status` must end clean), for the tests that protect a blocking case and for the ones reported as "sem Red".
- **A test that fails now and then.** Run the new front-end tests a few times: a missing wait shows up only sometimes.
- **A document that still describes the past.** Search `docs/`, `README.md` and the pull request description for what the change made false.

When a finding is of a kind already seen in another pull request and missing here, say so in "Fora do escopo", for the owner to decide whether it enters this list.

## Severity

| Severity | When |
|---|---|
| **Bloqueante** | A bug, a security flaw, a business rule violated, an acceptance criterion not met, a test that does not test what it says. It must not reach `main` |
| **Importante** | Nothing breaks today, but it costs later: needless complexity, duplication, a mismatch between code and documentation, an error path without a test |
| **Sugestão** | An optional improvement of the code of this issue; the owner decides. A problem outside the scope goes to "Fora do escopo", not here |

## Report

Most severe first.

```markdown
# Issue #<n> — <título>: revisão

Pull request: <link> · CI: <estado> · `check.ps1` local: <resultado>

Commit revisado: `<sha>`

Skills carregadas: <nomes> · Não instaladas: <nomes>, ou "nenhuma"

**Veredito:** <"Pode ir para a main" ou "Corrigir antes do merge">, em uma frase.

## Critérios de aceite

| Critério | Atendido? |
|---|---|
| <critério da issue> | Sim / Não: <motivo> |

## Testes

| ID | Confere com a issue? | Observação |
|---|---|---|
| T01 | Sim | |
| T02 | Não | Afirma só o status; a issue pede também a mensagem |

## Achados

### 1. [Bloqueante] <título curto>

`<arquivo>:<linha>` · <ID da regra, se houver>

**Problema.** <O que está errado.>

**Por que isso importa.** <A consequência prática.>

**Opções.** A) <...> B) <...>

**Recomendação.** <Qual opção, e por quê, para este projeto.>

**Impacto.** <O que muda no código, na arquitetura ou na manutenção.>

## O que está bom

<2 ou 3 pontos concretos, para o dono saber o que repetir.>

## Decisões para você

<Lista numerada: os achados que dependem de uma escolha sua.>

## Fora do escopo

<Cada problema fora do escopo da issue, em uma frase, com a issue: "#<m> (criada)", "#<m> (comentada)" ou "#<m> (já descartada)". O destino de cada uma é decidido no `/triar-issues`.>

Estado da issue: `<status:approved ou status:changes-requested>`. Próximo passo: <`/concluir-issue <n>`; ou "diga quais achados aplicar e rode `/executar-issue <n>` numa conversa nova"; ou, com o pull request já mesclado, "os achados escolhidos viram uma issue nova, por `/levantar-issue`">.
```

With no finding in a severity, or nothing outside the scope, say "nenhum". Never invent a problem to fill the report.
