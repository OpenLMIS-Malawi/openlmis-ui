---
name: sync-translations
description: Sync i18next catalog keys after English changes or when adding a language. Discover targets, prepare missing and stale keys for translation, preserve existing translations, then verify the catalogs.
---

# Sync translations

Use `public/locales/en.json` as the authoritative key set. Discover every other
`public/locales/*.json` as a target. Read the
[internationalization guide](../../../docs/rules/i18n-and-rtl.md).

## Prepare the translation input

From the repository root, run the read-only diff.

```bash
node --input-type=module <<'JS'
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const catalogDirectory = 'public/locales';
const readCatalog = (file) => JSON.parse(readFileSync(join(catalogDirectory, file), 'utf8'));
const english = readCatalog('en.json');
const targets = readdirSync(catalogDirectory, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && entry.name !== 'en.json')
  .map((entry) => entry.name)
  .sort();

const changes = [];
for (const file of targets) {
  const target = readCatalog(file);
  const missing = Object.fromEntries(
    Object.entries(english).filter(([key]) => !Object.hasOwn(target, key)),
  );
  const stale = Object.keys(target).filter((key) => !Object.hasOwn(english, key));
  if (Object.keys(missing).length || stale.length) {
    changes.push([file.slice(0, -'.json'.length), { missing, stale }]);
  }
}
process.stdout.write(`${JSON.stringify(Object.fromEntries(changes), null, 2)}\n`);
JS
```

It emits missing keys with their English text and stale key names per language.
Use that input for the human translation pass. Apply the requested translations
only to missing entries, remove stale entries and retain existing values verbatim.
Keep `en.json` as supplied. An empty catalog receives every English key.

Preserve ICU argument names, select values, placeholders and rich-text tags.
Localize plural categories and text while keeping the message structure.
English edits to tokens inside an existing key require separate reconciliation
in every affected translation. Flag those token changes to the author and retain
existing translated prose. For tour copy, keep Print as plain text and run
`pnpm vitest run src/features/onboarding/components/tour-text.test.ts`.

## Register and verify

For a new language, add it with its direction in `SUPPORTED_LANGUAGES` in
`src/lib/config.ts`, register its date loader in `DATE_LOCALES` in
`src/lib/date-locale.ts` and include it in `catalogs.test.ts`. Check font coverage and
RTL when appropriate.

```bash
pnpm sort-messages
pnpm vitest run src/integrations/catalogs.test.ts
pnpm tsc --noEmit
```

Rerun the catalog diff to confirm there are no missing or stale keys. A removed key
still typed in code needs its caller updated to the current catalog.
