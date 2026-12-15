# Composition lens

- Prefer existing workspace parts, primitive variants and feature-owned hooks before
  proposing a wrapper. Check the state owner and the consumer's choice of behavior.
- Preserve provider scope, portal ownership, render order, mount lifetime, focus,
  Suspense and pending/error boundaries. Follow cancellation, session guards,
  form updates and device writes through the entry point when moving behavior.
- Check keyboard and RTL behavior where it depends on layout or portal placement.
  See [generated UI and registry rules](../../../../docs/rules/ui-and-registry.md)
  and [the composition patterns skill](../../vercel-composition-patterns/SKILL.md).
