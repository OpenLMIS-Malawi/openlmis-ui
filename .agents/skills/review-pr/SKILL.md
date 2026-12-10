---
name: review-pr
description: Review an OpenLMIS UI pull request or branch against a pinned diff. Check correctness, structure, test value, conventions, React/shadcn practice and applicable legacy parity. Use for code review, regression checks, simplification review and explicit requests to get a PR ready.
---

# Review a PR

## Pin the review

1. Use the runtime's PR capability to read the requested PR, or review the local branch
   against its agreed base. Record the base, head, diff merge-base and, for CI on a
   synthetic merge, the tested merge SHA and its parents. Review the pinned diff,
   including the plan, commit messages and linked requirements. Report local edits
   outside the review scope. Use a disposable checkout when the shared branch may move.
2. Read the root [guide map](../../../AGENTS.md#guide-map), the relevant guides and the
   ticket's `plans/<KEY>.md`. Trace changed screens, consumers and server contracts.
   Check the PR description and confirm acceptance criteria and deliberate legacy drops.
3. Reuse gate results only when their provenance matches the candidate. A head job must
   name the pinned head SHA. A merge job must identify the tested merge SHA and match
   both the pinned head and the recorded base. Record the workflow, environment and
   covered commands. Run missing or relevant targeted gates in the pinned checkout.
   Use Biome, design-system lint, typecheck, targeted tests and build as the
   diff warrants. Keep the project's required CI and pre-push checks intact.

## Match review effort to risk

| Tier | Scope | Coverage |
|---|---|---|
| Small | Copy, documentation or a contained edit with no shared contract change | The lead traces the affected paths and gives both verdicts. Check locale keys or links when relevant. Delegate only when requested. |
| Normal | A feature behavior, shared import or bounded integration change | Use focused independent review of the affected lenses where available and authorized. Trace consumers and affected tests. |
| Full | Cross-cutting UI, shared primitives, session, permissions, offline, writes or multi-feature contracts | Cover correctness, structure, tests, conventions, React/shadcn and applicable legacy parity. Partition work by lens when delegation is available and authorized. Exercise representative out-of-feature callers and risk-specific behavior. |

Honor the requested reviewer count or model. Give each reviewer the pinned refs,
changed paths, local checkout, applicable plan and guides, existing gate results and
the [browser write guard](references/browser-write-guard.md). Use the runtime's
delegation capability. Reviewers cite concrete file and line evidence and leave the
candidate unchanged. If delegation is unavailable, state which lenses the lead covered
and report any independent review still missing.

## Review with the relevant lenses

- **Correctness.** Trace behavior through real entry points. Check empty, error, retry,
  cache key, async ordering and identity changes where applicable. Follow route loading
  and opening rights, suspended queries, guards, saved drafts and recoverable writes.
- **Structure.** Use [structure-audit](../structure-audit/SKILL.md) in diff mode.
  Follow import direction, ownership and affected consumers. Look for an existing seam
  before adding a helper. Preserve lifecycle and state ownership when simplifying.
- **Tests.** Use [test-audit](../test-audit/SKILL.md) in diff mode. Inspect the assertion
  and actual exercised boundary for each meaningful risk. Check that deletions retain
  any protection the change still needs and that mocks let the production fault surface.
- **Conventions.** Cite the applicable contributor guide, plan or PR rule. Check
  module boundaries, query keys, layout and URL state, i18next/RTL and deployed base
  paths where they apply. Preserve documentation audiences.
- **React and shadcn.** Read the relevant [project UI rules](../../../docs/rules/ui-and-registry.md)
  and the applicable React, composition and shadcn skills. Verify the app's custom
  behavior, including focus and lifecycle, with accessible queries or the browser
  when warranted. Check changed screens in English and Arabic at desktop and phone
  widths. For a shared change include one caller outside the feature. Attribute
  screenshots to the tested SHA.
- **Legacy parity.** Compare affected screens or cross-cutting flows on the same
  account and data. Check fields, filters, actions, validation, rights, loading and
  error recovery. Use the plan's accepted differences. Inspect network method,
  parameters and responses. If records are processed client-side, check the service
  API contract before proposing server-side filters, sorts or counts. Cite the legacy
  implementation or the observed behavior for a gap. Report unavailable coverage.

Use the runtime's authorized preview capability or an allowed isolated headless
browser. One driver operates a shared session at a time. Follow the
[shared browser write guard](references/browser-write-guard.md) before navigating to
either UI. Preserve the plan's screen evidence and use disposable fixtures for writes.

## Verify and report

Confirm each finding on the pinned candidate with code, an assertion, a controlled
reproduction or a browser observation. State the affected user or developer, scenario
and consequence. Give the supporting file and line. Mark plausible items as such and
record what could verify them. Combine duplicate findings. Rerun a review if its SHA
or checkout differs, or if it stopped before covering the assigned risk.

Every tier reports a **Structure verdict** and a **Tests verdict**, each with evidence.
A small change can report no relevant boundary or behavioral test impact. Cite the
changed scope and explain that result. Include the overall verdict, verified findings
by severity, gate results and remaining coverage limits.

For a review-only request, return the report. When fixes are authorized, reproduce
behavior regressions before changing source where practicable. Make the smallest
verified fix, preserve adequate tests and update any affected plan or guide. Rerun
the relevant gates and browser checks, and re-review the new SHA with the appropriate
lenses. Record refreshed verdicts. Commit, push or mutate a PR only within explicit
scope. Merging is a separate user decision and outside this review workflow.

When the review ends, stop the processes you started. Remove disposable review
checkouts and temporary copies of environment files after saving approved evidence.
