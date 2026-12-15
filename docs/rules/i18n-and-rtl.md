# Internationalization and RTL

### Internationalization (i18next)

Catalogs are runtime-fetched static assets in `public/locales/<lang>.json` using
`i18next-http-backend`. Deployments can correct strings without rebuilding.
`src/index.tsx` awaits `initI18n()` before rendering, so raw keys never paint.

- Use flat keys, such as `"users.title": "Users"`, never nested objects. Both `keySeparator`
  and `nsSeparator` are `false`. Use ICU MessageFormat for plurals/selects.
- `src/types/i18next.d.ts` type-imports `public/locales/en.json` for key checking. Keep keys
  alphabetically sorted with `pnpm sort-messages`, enforced before commits.
- A new language needs its catalog, a `LANGUAGE_METADATA` entry with `dir` in
  `src/lib/config.ts`, and a `DATE_LOCALES` entry in `src/lib/date-locale.ts` (type-checked).
- When `en.json` changes, use `sync-translations` to remove stale keys, translate missing
  keys and preserve existing translations across catalogs.
- Keep each English onboarding text or list point within 35 words. Use the same
  self-closing tour tokens in every language and keep Print as plain text. Run
  [the tour copy tests](../../src/features/onboarding/components/tour-text.test.ts)
  after editing tour copy.
- Store translation keys in Zod messages (`src/features/auth/lib/types.ts`). Resolve them
  with `t()` during render so existing errors follow language changes.

### Right-to-left support (RTL)

**Every screen must work in both directions.** The Malawi fork enables English only. Other
locale catalogs and RTL support stay for core merges.
`components.json` has `"rtl": true`, so `shadcn add` generates logical classes.

Direction follows language, never a separate setting. `LANGUAGE_METADATA` declares `dir`;
`getTextDirection()` handles region fallbacks (`ar-EG` is RTL). `TextDirectionProvider` in
`src/components/i18n/text-direction.tsx`, mounted by `src/index.tsx`, sets HTML `lang`/`dir` in a
layout effect before paint and supplies Base UI's `DirectionProvider`, including portals.

#### Rules for writing components

**Use logical direction utilities**, with the physical-side exceptions below:

| Instead of | Use |
|---|---|
| `ml-*` / `mr-*` | `ms-*` / `me-*` |
| `pl-*` / `pr-*` | `ps-*` / `pe-*` |
| `left-*` / `right-*` | `start-*` / `end-*` |
| `border-l` / `border-r` | `border-s` / `border-e` |
| `rounded-l-*` / `rounded-r-*` | `rounded-s-*` / `rounded-e-*` |
| `text-left` / `text-right` | `text-start` / `text-end` |
| `space-x-*` | `gap-*` on a flex/grid parent |
| `slide-in-from-left/right` | `slide-in-from-start/end` |

- Pass raw values to `t()`; never isolate them manually. `IsolatingICU` in
  `src/lib/isolate-values.ts`, used by `src/integrations/i18n.ts`, isolates plain `{value}`
  interpolations so names/codes retain their order in Arabic. Select, plural, number and
  date values are unchanged.
- Flip reading-axis icons with `rtl:rotate-180`: chevrons, arrows, `LogOutIcon`, `PanelLeftIcon`.
  Do not flip undo, search or chart icons (`RotateCcwIcon`, `SearchIcon`, `TrendingUpIcon`).
- Base UI floating components (tooltips, dropdowns, popovers) use logical `side` values:
  `"inline-start"` / `"inline-end"`.
- Classes matching physical `data-[side=left/right]` values stay physical, including select
  and dropdown slide animations.
- `Sidebar` and `Sheet` have physical `side` props; their borders, rail offsets and enter/exit
  translates must stay physical too. `AppSidebar` chooses its side with `useDirection()`.
  Revert migrations that logicalize `group-data-[side=left]:border-r`, offcanvas rail offsets
  or the sheet's `data-[side=right]:border-l` and translates.

#### Checking a change

Temporarily enable Arabic in `SUPPORTED_LANGUAGES` without committing the override.
Run `pnpm dev`, switch to العربية and walk the changed screen. Check padding, borders,
directional icons and portalled popovers/tooltips.
