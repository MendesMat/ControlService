Closes #<!-- issue number; use "Part of #N" when this pull request delivers only part of the issue -->

## What

<!-- What does this pull request change? One or two sentences. -->

## Why

<!-- Which business rule (cite its ID, e.g. USR-06), decision or problem motivates it? -->

## Tests

<!-- The numbered list of the issue, with the same IDs and sentences. Check the ones that pass, and explain below any that failed, changed or were skipped. -->

- [ ] T01 —

## How to test

<!-- Steps or requests (Scalar / .http file) that show the change working. -->

## Checklist

- [ ] Developed test-first: every behavior has a test that failed before the code existed
- [ ] `check.ps1` passes locally: build without warnings and all tests
- [ ] When `frontend/` changed: `npm run check` passes locally
- [ ] Nothing beyond the issue: no package, abstraction, migration or contract change it does not authorize
- [ ] Documentation updated (`docs/`, README) when behavior or decisions changed
- [ ] User-facing messages are verbatim from the feature document (CNV-16)
