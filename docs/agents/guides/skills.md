# Skills guide

The agent's environment may have general skills installed that apply to this code: `clean-code`, `test-driven-development`, `clean-architecture`, `domain-driven-design`, the ones of the design plugin and a few more. They are not the workflow commands of `.claude/skills/`: they are written for any project, so they sometimes recommend what this project decided against. This guide says when to use each one and what wins when a skill and the project disagree.

## Precedence

When a skill and the project disagree, this order decides, for any conflict, listed below or not:

1. The owner's explicit request in the conversation.
2. [AGENTS.md](../../../AGENTS.md), [docs/decisoes-de-arquitetura.md](../../decisoes-de-arquitetura.md) and the guides in [docs/agents/](../README.md).
3. The pattern of the nearest similar feature.
4. The skill.

If you think a project decision is wrong, say so to the owner, in the six points ([AGENTS.md, "The owner"](../../../AGENTS.md#the-owner)). Never work around a decision by citing a skill: a skill explains a practice, it does not authorize one.

## Which skills each command loads

Each command points to this table: load the skills of its row before the work they cover. Skip a skill whose condition does not apply: each one takes room in the conversation. If one is not installed, go on without it. The execution, re-execution and review reports say which ones were loaded and which were missing.

| Command | When it changes code | Only in these cases |
|---|---|---|
| `/abrir-milestone` | — | `domain-driven-design`, when the milestone brings a new part of the business |
| `/levantar-issue` | — | `domain-driven-design`, for a new aggregate, value object or invariant; `clean-architecture`, for a new use case or a doubt about the layer; `design-critique`, `accessibility-review` and `ux-copy`, for a new or changed screen |
| `/executar-issue` | `test-driven-development` and `clean-code` | `domain-driven-design`, when the Domain project changes; `clean-architecture`, when a class is added to the back-end; `accessibility-review`, for a new or changed screen |
| `/revisar-issue` | `clean-code` | The same cases as `/executar-issue`; and `security-review`, when the change touches sign-in, permissions or personal data |

`/triar-issues` and `/concluir-issue` load none. Code written outside the commands follows the row of `/executar-issue`.

## How far each skill goes

| Skill | What it is for here | Limit |
|---|---|---|
| `clean-code` | Naming, small functions, early returns, cohesive classes, in C# and in the front-end | [coding-conventions.md](coding-conventions.md) wins |
| `test-driven-development` | The Red, Green, Refactor cycle, in autonomous mode | The test rules of `/executar-issue` win: one test method per ID, the comment `// #<n>-Txx` on the line above it, no artificial Red, no pauses |
| `domain-driven-design` | What the project already adopted: aggregates, value objects, `Result` | Not a reason to add a building block the project does not use |
| `clean-architecture` | What the project already adopted: the four layers and the dependency rule ([architecture.md](architecture.md)) | Not a reason to add a layer, an interface or a pattern |
| `design-critique` | Usability, hierarchy and consistency of a screen | In the survey, what the owner accepts goes into the issue |
| `accessibility-review` | Contrast, keyboard, labels and focus | Its 44 × 44 pixel target is level AAA in WCAG 2.1: a suggestion, not a failure |
| `ux-copy` | A message or label that no document has yet | The owner approves the text (CNV-16), and the plain tone of CNV-15 wins |
| `security-review` | Sign-in, permissions and personal data | Its findings enter the review report like any other |
| `code-review` | Optional support in `/revisar-issue` | The review still follows its `SKILL.md`, and changes no code |
| `grill-me` | Testing a plan with questions | Only when the owner asks for it |

In a review, the preference of a skill alone is not a finding: a finding needs the issue, a rule in `docs/` or `AGENTS.md` behind it.

## Where the project decides differently

| Skill | The skill recommends | The project decides |
|---|---|---|
| `clean-architecture` | An interface for each dependency | An interface only where [architecture.md](architecture.md) already has one (repositories, `ICurrentUser`, the command and query handlers) |
| `domain-driven-design` | Domain events, specification, factory | Each needs the six points and the owner's approval ([AGENTS.md, "Proportionality"](../../../AGENTS.md#proportionality)) |
| `clean-code` | An exception instead of an error code | An expected failure is a `Result` with an `Error`; an exception is only for the unexpected ([architecture.md](architecture.md)) |
| `clean-code` | Comments that explain the context | A comment never cites a decision number, an issue or a pull request, except the ID of a test ([coding-conventions.md](coding-conventions.md)) |
| `test-driven-development` | Pauses for the navigator between steps | `/executar-issue` is continuous: the owner reviews afterwards, from the final report |

This table gets old: an updated skill may recommend something new. The precedence still decides, and a new conflict found during a task is proposed as a new row of this table in the same pull request.
