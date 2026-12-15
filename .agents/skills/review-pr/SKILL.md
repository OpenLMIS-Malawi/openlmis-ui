---
name: review-pr
description: Review an openlmis-ui pull request's diff with five reviewers in parallel - correctness, simplification, project conventions, React/shadcn best practices, and a side-by-side comparison with the legacy OpenLMIS UI so nothing regresses for users - then verify each finding, fix what is real, and get the PR ready to merge. Use whenever the user asks to review a PR or a branch, "run the review again", "code review and code simplify", "check our conventions", "check for regressions against the old UI", or "make sure the PR is ready to merge", even if they don't name the skill.
---

# Review PR

Every change to this app is reviewed against its PR diff, never against the whole
codebase. Five reviewers run in parallel because they look for different things, and none
of them is allowed to report a finding it has not checked.

The bar for the new UI is higher than "works": every screen in it must do at least
everything its legacy counterpart does, and feel clearly better doing it.

## 1. Pin down the diff

1. Find the PR: the number the user gave, or `gh pr view --json number,url,headRefName,baseRefName`
   for the current branch. With no PR, review the branch against `master`.
2. Get the diff with `gh pr diff <n>` (or `git diff origin/master...HEAD`) and the changed
   files with `gh pr diff <n> --name-only`.
   `gh pr view <n> --json title,body,commits` gives the description and commit messages
   the conventions reviewer checks. The ticket key in the description or branch
   (`feat/fm-14-...` is `FM-14`) names the plan, `plans/<KEY>.md`; every reviewer reads it.
3. `git status -s`: uncommitted changes are not in the PR. Commit or stash them first, or
   say they are out of scope.
4. Review a fixed commit in a worktree of its own, never the shared working copy, which
   the user may switch to another branch mid-review:
   `git worktree add ../<repo>-pr-<n> <head-sha>`, then `pnpm install --frozen-lockfile`
   and copy `.env` into it. Note the head SHA in every brief; if the branch moves on
   during the review, the findings are about the old commit, so say so. Do not edit files
   in the worktree while reviewers run.
5. Run the gates once here, in the worktree, so reviewers get the results instead of each re-running them:
   `pnpm tsc --noEmit`, `pnpm lint`, `pnpm lint:ds`, `pnpm test:run`, `pnpm build`. Avoid
   `pnpm check` at this stage, since it rewrites files.
6. List the screens the diff touches (routes under `src/routes/`, features, shared
   components) and, for each, its legacy counterpart. Note any change that reaches every
   page (the app shell, `src/components/ui/`, toasts, the header): it gets checked on a
   page outside the PR's feature too. The legacy UI lives under
   `/#!/...` on the instance `VITE_API_PROXY_TARGET` points at, e.g.
   `/#!/administration/users`.
7. Start `pnpm dev --port <free port> --strictPort` from the worktree if a browser check
   is needed. Other dev servers may be running, the user's among them; leave those alone.

## 2. Launch the five reviewers in parallel

Send all five `Agent` calls in a single message, each running in the background. Give
every reviewer the same brief:

- PR number, URL, base and head branch, the diff command, and the changed-file list
- The gate results from step 1
- The screens touched and their legacy URLs
- The plan file, `plans/<KEY>.md`, when there is one, and the legacy screenshots taken
  while planning, in `.screenshots/<KEY>/`. The plan is the baseline: its API map,
  server-side work and browser checks say what was intended, and its drops are deliberate
- AGENTS.md is the rulebook; read it first
- The worktree path and head SHA, and that it is the only tree to read or run
- The **browser rules** below, copied verbatim. Reviewer E drives the browser tool; any
  other reviewer that needs a browser runs its own headless script, as the rules say
- Scratch work (throwaway tests, copies) goes under the worktree's `.screenshots/` folder
  or is deleted before reporting; never copy the repo or `.env` anywhere else
- Return findings only, most severe first, each with: `file:line`, a one-sentence
  defect, a concrete failure scenario (inputs or steps, then the wrong result), and the
  evidence that confirmed it (code path read, test run, browser observation). Say
  "nothing found" rather than padding the list. Change no files and do not commit.

### Reviewer A: correctness

Hunts for real bugs introduced by the diff: wrong logic, off-by-one, broken edge cases
(empty, zero, one, many, missing fields), race conditions, stale cache, unhandled errors,
leaks, wrong query keys, loaders that block when they should defer (or the reverse),
suspended subtrees without a boundary, rights gating that shows or hides the wrong thing,
auth and session flows (sign in, sign out, 401, user switch, legacy session sync), URL
state that breaks Back or a shared link. It traces each suspicion through the code and
reproduces it in the browser or with a test before reporting. It runs the plan's
browser checks and confirms that earlier fixes on the branch still hold.

### Reviewer B: simplify and structure

Looks for code that is harder than it needs to be: duplication, dead or unused exports,
helpers that already exist in `src/lib/` or `src/components/`, needless state or effects,
abstractions with one caller, props nobody passes, types that could be inferred. Each
suggestion names the smaller version. It also runs the `structure-audit` skill in diff
mode and returns a **Structure verdict**: import direction, ownership and composition.

### Reviewer C: conventions

Checks the diff against AGENTS.md and the `docs/rules/` guides it links, since those
are the conventions. A lint pass catches only a few of them. The ones most often broken:

- **Structure**: features never import each other (only `reference-data` is shared);
  a feature keeps the `api/api.ts`, `api/queries.ts`, `components/`, `lib/types.ts`
  layout; query options use the key factory; shared code lives in `src/lib/` or
  `src/components/`
- **Data**: loaders defer with an unawaited `prefetchQuery` and block only for a
  permission check or a must-404 record; every `useSuspenseQuery` has a boundary above it
- **Pages**: `Workspace` parts rather than hand-rolled padding; list pages copy the
  Users page (URL owns the state, container queries not viewport breakpoints, the create
  action ends the toolbar); short forms are URL-owned dialogs built from `form-dialog/`
  and `useAppForm`, yes/no settings are `SwitchField`s
- **Code**: `@/` imports, kebab-case files, `type` over `interface`, tests colocated,
  meaningful regression coverage for our decisions and integration, no redundant tests
  or tests of stock dependency behavior, logical CSS only, `BASE_URL` for assets, no
  `import.meta.env` for anything that varies per environment, auth state only through
  the store
- **Tests**: it runs the `test-audit` skill in diff mode and returns a **Tests verdict**
- **Text**: English labels in Title Case, flat and sorted translation keys present in
  every locale, Zod messages as keys, comments of at most one line with no ticket
  references, no em dashes anywhere (code, copy, docs, commits, PR)
- **Docs**: AGENTS.md, README.md and `docs/` updated where the diff changes what they
  describe, each kept to its own audience
- **The PR itself**: the description follows the Pull Request Format (ticket link,
  `## Changes` as one-line bullets, no Screenshots section, empty sections left out),
  commits are conventional (`feat:`, `fix:`, `refactor:`...), no Co-Authored-By lines, and
  the diff contains nothing unrelated to the PR's purpose. A change that
  reaches every page riding in a feature PR is reported with a suggestion to split it
- **The plan**: a ticket PR carries `plans/<KEY>.md`; every acceptance criterion in it
  is met, and the plan still matches what was built

It quotes the AGENTS.md rule each finding breaks. A rule the diff breaks for a good
reason is still reported, so the user can decide whether the rule or the code changes.

### Reviewer D: React and shadcn practice

Loads the `vercel-react-best-practices`, `vercel-composition-patterns` and `shadcn` skills
and applies them to the diff. Covers: re-renders and memoization that matter, waterfalls,
bundle weight and lazy loading, composition over boolean props, variant props instead of
`className` on shadcn components (the `no-restyle` rule), stock primitives in the
registry-bound folders (`data-table/`, `form-dialog/`, `form/`), RTL (logical classes
only, `rtl:rotate-180` on reading-axis icons, logical `side` props), accessibility (labels,
roles, focus, keyboard, colour never the only signal), and the four states of every list
(rows, skeleton, empty, error with retry). It checks the screen in Arabic as well as in
English, and at a phone width as well as a desktop one.

When the diff touches `src/components/ui/`, it renders the changed component in a
throwaway test and checks roles and names with `getByRole` (a listbox stays a listbox, a
button keeps its name), since a change can look right and still break screen readers.
A screenshot counts as evidence only if it was taken from the head SHA.

### Reviewer E: legacy UI parity

Opens each touched screen in both UIs, signed in as the same user, and compares them from
the user's side, not the code's. It is the reviewer that drives the browser tool:

- **Capability**: every field, column, filter, sort, action, validation rule, message and
  rights check the legacy screen has. Anything missing in the new UI is a regression
  unless the PR or the plan names it as a drop.
- **Data**: the same records, counts and values for the same user and filters. A number
  that differs is a bug in one of them; find out which.
- **Experience**: where the new screen is not clearly better, say so. Compare clicks to
  finish the task, loading and empty states, error recovery, wording, mobile and
  keyboard use.
- **Server-side work**: sorting, filtering, paging, searching or counting done in the
  browser, in either UI: a request with no paging, sort or filter params that returns
  everything and is then worked on locally. For each, check the endpoint's API definition
  (`src/main/resources/api-definition.yaml` in the service repo) for params that do it on
  the server. The new UI doing it client-side when the server can is a finding, unless
  the plan records why it stays client-side; legacy doing it is a chance to improve,
  reported with the params to use.

The legacy source is on GitHub under `OpenLMIS` (`openlmis-*-ui`,
`openlmis-ui-components`, `openlmis-ui-layout`); read it with
`gh api` or `gh search code` when the behaviour behind a screen is unclear. Findings
anchor to the new UI's file and line, and quote what legacy does.

### Browser rules (give these to every reviewer, and to every `plan-implementation` researcher)

- Every browser runs headless; never open a visible window. The `playwright` browser tool
  is started with `--headless --isolated`.
- The browser tool is one browser shared by every agent in the session, so only one agent
  drives it at a time. Any other agent that needs a browser at the same time runs its own
  headless Chrome from a Node script under `.screenshots/<KEY>/`, importing the project's
  `playwright-core` and launching with
  `chromium.launch({ channel: 'chrome', headless: true })`, which uses the installed Chrome.
  The rules below apply to scripts too, and a script closes its browser in a `finally`.
- The API target is a shared server. **Never let a write reach it**: route every
  non-`GET` request under `/api/` to a stub (`route.fulfill`), except
  `POST /api/oauth/token` for signing in. A real write needs the user's explicit
  permission for that one request.
- Match stubs on the app's origin, `http://localhost:<port>/api/**`, not `**/api/**`: in
  `pnpm dev` the second also catches source modules such as `src/features/*/api/api.ts`, and
  a stubbed module leaves a blank page. Register them on the browser context when a check
  opens more than one tab.
- Always `page.unrouteAll({ behavior: 'ignoreErrors' })` in a `finally`, or a stale route
  breaks the next check.
- Sign in with the account the user gave. If the session has expired, sign in again
  rather than reporting the redirect to `/login` as a bug.
- Legacy UI is read-only as well: look, filter and open things, never save.
- Recharts animates on mount and resize, so wait before judging a chart.
- Save screenshots, at desktop and phone width, to `.screenshots/<KEY>/` in the project,
  or `.screenshots/pr-<n>/` when there is no ticket. The folder is gitignored; never save
  them anywhere else. In `browser_run_code`, use `page.screenshot({ path })`.
- A page with unsaved changes raises the browser's own leave prompt on reload or a new
  address. The browser tool intercepts it and waits; answer it with `browser_handle_dialog`,
  and prefer in-app navigation between checks.
- In `browser_run_code`, wait with `page.waitForTimeout`; `setTimeout` is not defined there.
- When the server answers `502` or other `5xx`, wait a minute and retry. If it stays
  down, say which checks could not run; never report them as passing.
- Stop only the processes you started, by PID. `pkill -f` with a pattern that appears in
  your own command line kills your own shell.

## 3. Verify

A reviewer that tested the wrong tree or commit, or stopped half way, is rerun rather than
trusted.

When all five have reported, merge their findings and drop duplicates. For every
finding that remains, check it yourself or with a verification agent. Read the code path,
reproduce the scenario, and keep only what is **confirmed**. Mark anything that is likely
but not reproduced as **plausible**. Discard style preferences that AGENTS.md does not
back.

## 4. Report, then fix

Give the Structure and Tests verdicts. Report confirmed findings first, including broken conventions, ranked by severity, each in one or two lines with
`file:line`. Then list plausible ones and what would confirm them. List parity gaps
separately, since they are product calls: the fix may belong in a later PR.

If the user asked for a review only, stop there. If they asked for the PR to be ready,
continue:

1. Fix each confirmed finding. For a product bug, start with a meaningful failing test
   that reproduces it, then make it pass. Reuse adequate existing coverage for safe
   refactors and test cleanup; do not add tests for formatting or documentation fixes.
   Keep fixes small and in the style of the surrounding code.
   When a fix changes what the plan says, update `plans/<KEY>.md` in the same commit.
2. Re-run the gates from step 1, plus `pnpm check`.
3. Recheck any fixed behaviour in the browser, under the browser rules.
4. Commit with a conventional message (`fix:`, `refactor:`, `docs:`) and push to the PR
   branch. No Co-Authored-By lines.
5. Wait for CI (`gh pr checks <n>`) and confirm `gh pr view <n> --json mergeStateStatus`
   is `CLEAN`.
6. When the PR has grown a lot since the review, above all with changes that reach every
   page, run the review again before asking to merge.
7. Clean up: stop the dev server you started, and remove the worktree and every scratch
   folder, since they may hold a copy of `.env`.

**Never merge.** Merging is the user's call, every time.
