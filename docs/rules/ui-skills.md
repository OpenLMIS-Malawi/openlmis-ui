# UI skill references

Use the repository's [generated UI and registry rules](ui-and-registry.md) with the
vendored skills. Their canonical copies live in `.agents/skills/` and retain their
upstream sources and versions in [skills-lock.json](../../skills-lock.json).

- For an existing component, read the [shadcn skill](../../.agents/skills/shadcn/SKILL.md),
  the source and its typed variants. Preserve OpenLMIS overrides, use pnpm, use
  layout wrappers and run the project's design-system lint. See the table in the
  generated UI guide before regenerating a primitive.
- For a new flow or screen, use [frontend design](../../.agents/skills/frontend-design/SKILL.md)
  with the [workspace, list](workspace-and-lists.md) and [form rules](forms-and-dialogs.md).
  Preserve the app shell and semantic tokens and check narrow widths and RTL.
- For React structure or performance, use
  [React best practices](../../.agents/skills/vercel-react-best-practices/SKILL.md)
  and [composition patterns](../../.agents/skills/vercel-composition-patterns/SKILL.md)
  where their rules fit this Vite SPA. TanStack owns route loading and our query
  lifecycle. Check mounts, app-owned providers, idle preloads and network order
  with the [routing guide](routing-and-data.md).
- For skill changes, use [skill creator](../../.agents/skills/skill-creator/SKILL.md).
  Add project rules in project guides and skills. Keep each vendored package unchanged
  and verify Codex and Claude discovery in a clean checkout after changing links.
