# Skills guide

The agent's environment may have general skills installed that apply to this code: `clean-code`, `test-driven-development`, `clean-architecture`, `domain-driven-design`, `code-review`, `security-review`, `design-critique` and `accessibility-review`. They are not the workflow commands of `.claude/skills/`: they are written for any project, so they sometimes recommend what this project decided against. This guide says when to use each one and what wins when a skill and the project disagree.

## Precedence

When a skill and the project disagree, this order decides, for any conflict, listed below or not:

1. The owner's explicit request in the conversation.
2. [AGENTS.md](../../../AGENTS.md), [docs/decisoes-de-arquitetura.md](../../decisoes-de-arquitetura.md) and the guides in [docs/agents/](../README.md).
3. The pattern of the nearest similar feature.
4. The skill.

If you think a project decision is wrong, say so to the owner, in the six points ([AGENTS.md, "The owner"](../../../AGENTS.md#the-owner)). Never work around a decision by citing a skill: a skill explains a practice, it does not authorize one.

## Required

`/executar-issue` loads both skills below, and `/revisar-issue` loads `clean-code`. In code written outside the commands, load them yourself.

| Skill | When | How |
|---|---|---|
| `clean-code` | Before writing, changing or reviewing C# or the front-end code | Naming, small functions, early returns, cohesive classes. Where it disagrees with [coding-conventions.md](coding-conventions.md), the conventions win |
| `test-driven-development` | In `/executar-issue`, for the back-end and the front-end | In autonomous mode. The test rules of `/executar-issue` win over the skill's: one test method per ID, the comment `// #<n>-Txx` on the line above it, no artificial Red, and the execution runs without pauses |

## By situation

| Skill | Use it | Limit |
|---|---|---|
| `clean-architecture` | As a reference for what the project already adopted: the four layers and the dependency rule ([architecture.md](architecture.md)) | Not a reason to add a layer, an interface or a pattern |
| `domain-driven-design` | As a reference for what the project already adopted: aggregates, value objects, `Result` | Not a reason to add a domain building block the project does not use |
| `code-review` | As support in `/revisar-issue` | The review still follows its `SKILL.md`: findings against the issue, the rules and `AGENTS.md`, and it changes no code |
| `design-critique` and `accessibility-review` | In `/levantar-issue` of a new screen, to evaluate it | Their findings follow the precedence above; what is accepted goes into the issue |
| `security-review` | In an issue that touches sign-in, permissions or personal data | Its findings follow the precedence above, like any other |

## Where the project decides differently

| Skill | The skill recommends | The project decides |
|---|---|---|
| `clean-architecture` | An interface for each dependency | An interface only where [architecture.md](architecture.md) already has one (repositories, `ICurrentUser`, the command and query handlers) |
| `domain-driven-design` | Domain events, specification, factory | Each needs the six points and the owner's approval ([AGENTS.md, "Proportionality"](../../../AGENTS.md#proportionality)) |
| `clean-code` | An exception instead of an error code | An expected failure is a `Result` with an `Error`; an exception is only for the unexpected ([architecture.md](architecture.md)) |
| `clean-code` | Comments that explain the context | A comment never cites a decision number, an issue or a pull request, except the ID of a test ([coding-conventions.md](coding-conventions.md)) |
| `test-driven-development` | Pauses for the navigator between steps | `/executar-issue` is continuous: the owner reviews afterwards, from the final report |

This table gets old: an updated skill may recommend something new. The precedence still decides, and a new conflict found during a task is proposed as a new row of this table in the same pull request.
