---
name: plan-implementation
description: Plan an OpenLMIS UI ticket or local change before implementation. Use a short local plan when requirements are known. Research Jira, legacy behavior, rights, APIs and UI/UX for new capabilities or unclear acceptance criteria.
---

# Plan implementation

Read the root [guide map](../../../AGENTS.md#guide-map), the relevant source and any
existing plan. Record decisions and verification in `plans/<KEY>.md`, or
`plans/<slug>.md` for work without a ticket. Update an adequate existing plan when needed.

## 1. Choose the planning path

- **Known local change.** For a small fix, refactor or documented requirement, record the
  user-facing or developer outcome, scope, affected paths, preserved contracts and
  focused verification. Use supplied criteria and local evidence. Look up Jira or
  walk legacy only if either can resolve a meaningful gap. An explicit request to
  implement an agreed change lets the work continue after this short plan.
- **New capability or unclear behavior.** Read the issue and exact acceptance criteria,
  then research legacy and the service API where applicable. Read linked issues, parent
  and subtasks only as needed for scope and criteria. Follow the
  [Jira access and delegation settings](references/jira-access.md) for Jira reads.
  Record relevant comments, attachments and open decisions. Planning does not authorize
  Jira writes.

## 2. Research in parallel

For a feature needing legacy research, use the runtime's authorized delegation
capability for the three scopes below, or cover them directly. Give researchers the
ticket, acceptance criteria, parent story and the
[shared browser write guard](../review-pr/references/browser-write-guard.md).
Use one driver for any shared preview. Record evidence and note unavailable reads
when the test server stays down.

### Researcher A: legacy in the browser

Signs into the legacy UI on the instance `VITE_API_PROXY_TARGET` points at, as the
account the user gave, and walks every screen the ticket covers:

- The route (`/#!/...`), how a user gets there, and which rights show or hide it
- Every field, column, filter, sort, action, validation, message and empty or error state
- The API calls each step makes, captured from the network: method, path, query, the
  response fields the screen actually uses, and the status codes seen
- What is slow, confusing, broken or missing, with timings
- Work the screen does in the browser: a request with no paging, sort or filter params
  that returns everything, then pages, sorts, filters or counts locally
- Screenshots at desktop and phone width, saved to `.screenshots/<KEY>/` as the browser
  write guard describes, for later comparison in `review-pr`

For plumbing tickets with no screen (auth, caching, errors), it observes the behaviour
instead: what legacy stores, when it redirects, what the user sees.

### Researcher B: legacy source and the API

Reads how legacy does it in code: the OpenLMIS UI repos on GitHub (`openlmis-*-ui`,
`openlmis-ui-components`, `openlmis-ui-layout`), found with `gh search code` or
`gh api`. It then reads the backend contract for every endpoint involved, in the
service's API definition (`src/main/resources/api-definition.yaml`, RAML despite the
extension, in repos such as
`openlmis-referencedata`, `openlmis-requisition`, `openlmis-fulfillment`,
`openlmis-auth`), and returns:

- Each endpoint: method, path, parameters, paging and sorting, request and response
  shape, the right it requires, and its error responses
- Business rules the legacy UI enforces client-side that the new UI must enforce too
- Work legacy does client-side that belongs on the server (sorting, filtering, paging,
  searching, counting): for each, whether the endpoint already supports it and with
  which params, or why it cannot and what that costs on large data
- Caching, offline or batching tricks legacy relies on
- File and line references for everything it claims

### Researcher C: this codebase

Finds what the new UI already has to build on: features, `reference-data` lookups,
query options and keys, shared components (`data-table/`, `form-dialog/`, `form/`,
`workspace.tsx`), rights in `RIGHTS`, translation keys, nav entries in `NAV_GROUPS`, and
the closest existing screen to copy (the Users page for lists, the user dialog for short
forms). It lists what is missing and which AGENTS.md rules apply.

## 3. Think about the UI/UX

For a new screen, follow the
[project UI skill reference](../../../docs/rules/ui-skills.md) and the applicable
design skills. Existing components start with their current app variants. Decide for
each screen what to port, improve or drop.

- **Port**: legacy gets it right; keep the behaviour and restyle it in this app's system
- **Improve**: same capability, less friction (fewer clicks, better defaults, inline
  validation, clearer wording, useful empty and error states, works on a phone)
- **Drop**: legacy baggage no user needs; say why, since it is a product call

Nothing a legacy user relies on may go missing without being named as a drop. The new
screen must feel clearly better, never merely different. Follow the app's own patterns
first (list page, dialog versus page, `Workspace`, rights-gated parts), cover every
state (loading, empty, no matches, error with retry), and check RTL and phone width.
Where a choice is genuinely open, give a recommendation and the alternative.

## 4. Write the plan

Write `plans/<KEY>.md` with these sections, leaving out any that do not apply:

```markdown
# <KEY>: <ticket summary>

<ticket URL> · Parent: <parent key and summary>

## Scope
What this PR changes and what it does not. A change that reaches every page (the app
shell, `src/components/ui/`, toasts, the header) gets its own small PR rather than
riding along, unless the feature cannot ship without it.

## Summary
Plain language for anyone on the team: what the feature is for, how it works in legacy
today, what the new UI will do and what changes for users. No code.

## Acceptance Criteria
| AC | How it is met | How it is checked |

## Legacy Today
Screens and routes, rights, behaviour step by step, known problems, with screenshots
referenced by legacy URL.

## Agent Brief
- API map: | Step | Method and path | Params | Fields used | Right | Legacy ref |
- Data flow: which loader blocks and which defers, query keys, what lives in the URL
- Server-side work: what legacy does in the browser that moves to the server, and what
  stays client-side because the API cannot do it
- Files: to add and to change, following the feature layout
- Reuse: existing components, hooks and lookups
- Rules: the business rules to enforce, with their legacy source
- Translations: new keys
- Tests: meaningful regressions to protect, existing coverage to reuse, and the cheapest
  useful boundary for each gap (use `test-audit` for disputed value). New tests come
  before the code they cover; trust stock dependencies. Include browser checks that
  `review-pr` runs where a unit or component test cannot prove the behavior
- Risks and edge cases

## UI/UX
What legacy looks like, and what to port, improve or drop and why. States, phone
width, RTL, accessibility.

## Decisions
Choices made, with the reason. Include anything the AC asks to "decide and record".

## Open Questions
What the user or product owner must answer before or during the build.

## Steps
Ordered, small, each ending in something verifiable.
```

The Summary is for humans: short, plain, and with no endpoint names. Everything an agent
needs goes in the Agent Brief, and nothing in the plan duplicates AGENTS.md; link to it
instead. Follow the house rules: Title Case headings and labels, no em dashes.

## 5. Stop for approval

For a plan-only request, return the plan link, summary, UX decisions and open
questions. Resolve material scope or product decisions before implementing dependent
work. When implementation is already authorized, follow the agreed plan and carry
its decisions into verification.

1. Create the branch (`feat/<key>-<slug>`, lowercase), and commit the plan first as
   `docs: plan <KEY>`.
2. Build it step by step. When a new test earns its place under AGENTS.md, write it
   failing first, then the code that makes it pass. Reuse adequate existing coverage;
   do not add a test for every component, function or implementation step.
   Keep the plan true: when the build departs from the plan, update the plan in the
   same PR rather than leaving it stale.
3. Link the ticket at the top of the PR description, and run `review-pr` before asking to
   merge.
