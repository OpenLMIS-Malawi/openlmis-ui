// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ESTree, parseSync, Visitor } from 'vite';
import { expect, it } from 'vitest';

const sharedFeatureImports = new Set([
  'src/components/app-shell/app-header.tsx -> src/features/system-notifications/components/system-notifications.tsx',
  'src/components/app-shell/error-fallback.tsx -> src/features/auth/lib/access.ts',
  'src/components/app-shell/list-error.tsx -> src/features/auth/lib/access.ts',
  'src/components/app-shell/nav-access.ts -> src/features/auth/api/queries.ts',
  'src/components/app-shell/nav-access.ts -> src/features/auth/lib/requisition-access.ts',
  'src/components/app-shell/nav-access.ts -> src/features/auth/lib/rights.ts',
  'src/components/app-shell/nav-access.ts -> src/features/auth/store/login-data.ts',
  'src/components/app-shell/nav-access.ts -> src/features/requisitions/lib/offline-access.ts',
  'src/components/app-shell/nav-user.tsx -> src/features/auth/hooks/use-auth-actions.ts',
  'src/components/app-shell/nav-user.tsx -> src/features/auth/store/login-data.ts',
  'src/components/app-shell/offline-sign-out.tsx -> src/features/auth/store/login-data.ts',
  'src/components/app-shell/status-page.tsx -> src/features/auth/store/login-data.ts',
  'src/components/auth/session-expired-dialog.tsx -> src/features/auth/api/api.ts',
  'src/components/auth/session-expired-dialog.tsx -> src/features/auth/hooks/use-auth-actions.ts',
  'src/components/auth/session-expired-dialog.tsx -> src/features/auth/lib/types.ts',
  'src/components/auth/session-expired-dialog.tsx -> src/features/auth/store/login-data.ts',
  'src/hooks/use-downloaded-scopes.ts -> src/features/auth/lib/session.ts',
  'src/hooks/use-offline-session.ts -> src/features/auth/store/login-data.ts',
  'src/hooks/use-print-report.ts -> src/features/auth/api/queries.ts',
  'src/hooks/use-print-report.ts -> src/features/auth/lib/access.ts',
  'src/hooks/use-print-report.ts -> src/features/auth/lib/session.ts',
  'src/hooks/use-print-report.ts -> src/features/auth/store/login-data.ts',
  'src/hooks/use-reload-for-user.ts -> src/features/auth/store/login-data.ts',
  'src/integrations/axios.ts -> src/features/auth/lib/session.ts',
  'src/integrations/axios.ts -> src/features/auth/store/login-data.ts',
  'src/integrations/local-db.ts -> src/features/auth/store/login-data.ts',
  'src/integrations/tanstack-query.ts -> src/features/auth/store/login-data.ts',
  'src/lib/offline-access.ts -> src/features/auth/store/login-data.ts',
  'src/lib/offline-coordinator.ts -> src/features/auth/store/login-data.ts',
  'src/lib/scan-expiry-acknowledgements.ts -> src/features/auth/store/login-data.ts',
  'src/lib/session-resumed.ts -> src/features/auth/store/login-data.ts',
  'src/lib/session-scope.ts -> src/features/auth/lib/session.ts',
  'src/lib/session-scope.ts -> src/features/auth/store/login-data.ts',
  'src/lib/settle-few.ts -> src/features/auth/lib/session.ts',
  'src/lib/upload-access.ts -> src/features/auth/store/login-data.ts',
]);
const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs'];
const registryPackages = {
  'data-table': '@tanstack/react-table',
  form: '@tanstack/react-form',
  'form-dialog': '@tanstack/react-form',
};
const testFile = (name: string) =>
  /^(?:src\/test-utils|tests)\//.test(name) ||
  /(?:^|\/)(?:__tests__|__mocks__|fixtures)\//.test(name) ||
  /(?:\.(?:test|spec|bench)|-fixtures)\.[^/]+$/.test(name);
const featureName = (path: string) => /^src\/features\/([^/]+)\//.exec(path)?.[1];
const sharedModule = (path: string) => /^src\/(?:lib|hooks|integrations|components)\//.test(path);
const browserGlobals = new Set(['window', 'globalThis', 'self', 'global']);

function literalString(node: ESTree.Node | null | undefined) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length)
    return node.quasis[0].value.cooked;
}

function propertyName(node: ESTree.Node, computed: boolean) {
  return !computed && node.type === 'Identifier' ? node.name : literalString(node);
}

function browserName(node: ESTree.Node): string | undefined | null {
  if (node.type === 'Identifier') return node.name;
  if (
    node.type === 'ChainExpression' ||
    node.type === 'ParenthesizedExpression' ||
    node.type === 'TSAsExpression' ||
    node.type === 'TSNonNullExpression'
  )
    return browserName(node.expression);
  if (node.type === 'MemberExpression' && browserGlobals.has(browserName(node.object) ?? ''))
    return propertyName(node.property, node.computed);
}

function importTarget(importer: string, value: string, files: ReadonlySet<string>) {
  const name = value.split(/[?#]/, 1)[0];
  const local = name.startsWith('@/')
    ? posix.normalize(`src/${name.slice(2)}`)
    : name.startsWith('.')
      ? posix.join(posix.dirname(importer), name)
      : name.startsWith('/src/')
        ? posix.normalize(name.slice(1))
        : undefined;
  if (!local) return name;
  const stem = local.replace(/\.[cm]?jsx?$/, '');
  const candidates = [
    local,
    ...sourceExtensions.map((ext) => stem + ext),
    ...[...sourceExtensions, '.json'].map((ext) => `${local}/index${ext}`),
  ];
  return candidates.find((candidate) => files.has(candidate)) ?? local;
}

function registryAllows(folder: keyof typeof registryPackages, target: string) {
  return (
    target === 'react' ||
    target === 'lucide-react' ||
    target === registryPackages[folder] ||
    target === 'src/lib/utils.ts' ||
    target.startsWith(`src/components/${folder}/`) ||
    target.startsWith('src/components/ui/')
  );
}

function inspectModule(path: string, source: string, files: ReadonlySet<string>) {
  const issues = new Set<string>();
  const pairs = new Set<string>();
  if (testFile(path)) return { issues, pairs };
  const { program, errors } = parseSync(path, source);
  if (errors.length) throw new Error(`Cannot parse ${path}: ${JSON.stringify(errors)}`);

  const sourceFeature = featureName(path);
  const registry = /^src\/components\/(data-table|form|form-dialog)\//.exec(path)?.[1] as
    | keyof typeof registryPackages
    | undefined;
  const addImport = (node: ESTree.Node | null) => {
    const value = literalString(node);
    if (!value) return;
    const target = importTarget(path, value, files);
    const targetFeature = featureName(target);
    const pair = `${path} -> ${target}`;
    if (testFile(target)) issues.add(`Production imports test code: ${pair}`);
    if (targetFeature && targetFeature !== 'reference-data') {
      if (sourceFeature && sourceFeature !== targetFeature) {
        issues.add(`Cross-feature import: ${pair}`);
      } else if (sharedModule(path)) {
        pairs.add(pair);
        if (!sharedFeatureImports.has(pair)) issues.add(`New shared feature import: ${pair}`);
      }
    }
    if (registry && !registryAllows(registry, target)) issues.add(`Registry dependency: ${pair}`);
  };

  const checkBrowserApi = (object: ESTree.Node, property: string | null | undefined) => {
    const name = browserName(object);
    if (name === 'crypto' && property === 'randomUUID' && path !== 'src/lib/random-id.ts')
      issues.add(`${path} uses crypto.randomUUID; use randomId()`);
    if (name === 'navigator' && property === 'onLine' && path !== 'src/lib/online.ts')
      issues.add(`${path} uses navigator.onLine; use the online module`);
  };
  const checkDestructuring = (pattern: ESTree.Node, object: ESTree.Node | null) => {
    if (pattern.type !== 'ObjectPattern' || !object) return;
    for (const property of pattern.properties) {
      if (property.type === 'Property')
        checkBrowserApi(object, propertyName(property.key, property.computed));
    }
  };

  new Visitor({
    ImportDeclaration: ({ source }) => addImport(source),
    ExportNamedDeclaration: ({ source }) => addImport(source),
    ExportAllDeclaration: ({ source }) => addImport(source),
    ImportExpression: ({ source }) => addImport(source),
    TSImportType: ({ source }) => addImport(source),
    TSExternalModuleReference: ({ expression }) => addImport(expression),
    MemberExpression: ({ object, property, computed }) =>
      checkBrowserApi(object, propertyName(property, computed)),
    VariableDeclarator: ({ id, init }) => checkDestructuring(id, init),
    AssignmentExpression: ({ left, right }) => checkDestructuring(left, right),
  }).visit(program);
  return { issues, pairs };
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = new Set(
  readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/')),
);
const production = [...files]
  .filter((path) => !testFile(path) && sourceExtensions.includes(posix.extname(path)))
  .sort();

const productionAreas = {
  features: production.filter((path) => featureName(path)),
  shared: production.filter(sharedModule),
  entryPointsAndTypes: production.filter((path) => !sharedModule(path) && !featureName(path)),
};

it.each(Object.entries(productionAreas))('checks module boundaries in %s', (area, paths) => {
  const actualPairs = new Set<string>();
  const issues = [];
  for (const path of paths) {
    const inspection = inspectModule(path, readFileSync(join(root, path), 'utf8'), files);
    issues.push(...inspection.issues);
    for (const pair of inspection.pairs) actualPairs.add(pair);
  }
  if (area === 'shared') {
    for (const pair of sharedFeatureImports) {
      if (!actualPairs.has(pair)) issues.push(`Remove retired shared feature import: ${pair}`);
    }
  }
  expect(issues).toEqual([]);
});

const fixtureFiles = new Set([
  'src/components/ui/combobox.tsx',
  'src/components/shared/page-visibility.tsx',
  'src/features/auth/store/login-data.ts',
  'src/features/products/lib/types.ts',
  'src/features/requisitions/lib/fixtures/builders.ts',
  'src/hooks/use-mobile.ts',
  'src/lib/utils.ts',
  'src/test-utils/inventory-writes.ts',
]);

it.each([
  [
    'relative feature import',
    'src/features/auth/lib/state.ts',
    "import '../../products/lib/types';",
    'Cross-feature import: src/features/auth/lib/state.ts -> src/features/products/lib/types.ts',
  ],
  [
    'alias feature import from reference data',
    'src/features/reference-data/lib/types.ts',
    "import '@/features/products/lib/types';",
    'Cross-feature import: src/features/reference-data/lib/types.ts -> src/features/products/lib/types.ts',
  ],
  [
    'type re-export',
    'src/features/auth/lib/state.ts',
    "export type { Product } from '@/features/products/lib/types';",
    'Cross-feature import: src/features/auth/lib/state.ts -> src/features/products/lib/types.ts',
  ],
  [
    'inline import type',
    'src/features/auth/lib/state.ts',
    "type Product = import('../../products/lib/types').Product;",
    'Cross-feature import: src/features/auth/lib/state.ts -> src/features/products/lib/types.ts',
  ],
  [
    'dynamic registry import',
    'src/components/form/extra.tsx',
    "const load = () => import('../../hooks/use-mobile');",
    'Registry dependency: src/components/form/extra.tsx -> src/hooks/use-mobile.ts',
  ],
  [
    'direct registry dependency on a UI adapter',
    'src/components/form-dialog/extra.tsx',
    "import '@/components/shared/page-visibility';",
    'Registry dependency: src/components/form-dialog/extra.tsx -> src/components/shared/page-visibility.tsx',
  ],
  [
    'package for a different registry folder',
    'src/components/data-table/extra.tsx',
    "import '@tanstack/react-form';",
    'Registry dependency: src/components/data-table/extra.tsx -> @tanstack/react-form',
  ],
  [
    'shared import of Auth',
    'src/lib/another-session.ts',
    "export * from '@/features/auth/store/login-data';",
    'New shared feature import: src/lib/another-session.ts -> src/features/auth/store/login-data.ts',
  ],
  [
    "production component importing its own feature's fixture",
    'src/features/stock-events/components/inventory.tsx',
    "import '../../../test-utils/inventory-writes';",
    'Production imports test code: src/features/stock-events/components/inventory.tsx -> src/test-utils/inventory-writes.ts',
  ],
  [
    'production code importing a fixture from its feature',
    'src/features/requisitions/lib/draft.ts',
    "import './fixtures/builders';",
    'Production imports test code: src/features/requisitions/lib/draft.ts -> src/features/requisitions/lib/fixtures/builders.ts',
  ],
  [
    'UUID method',
    'src/lib/example.ts',
    'crypto.randomUUID();',
    'src/lib/example.ts uses crypto.randomUUID; use randomId()',
  ],
  [
    'browser-global bracket UUID method',
    'src/lib/example.ts',
    "window['crypto']?.['randomUUID']();",
    'src/lib/example.ts uses crypto.randomUUID; use randomId()',
  ],
  [
    'browser-global connectivity property',
    'src/lib/example.ts',
    "globalThis.navigator['onLine'];",
    'src/lib/example.ts uses navigator.onLine; use the online module',
  ],
  [
    'destructured connectivity property',
    'src/lib/example.ts',
    "const { onLine: connected } = self['navigator'];",
    'src/lib/example.ts uses navigator.onLine; use the online module',
  ],
])('rejects %s', (_case, path, source, issue) => {
  expect([...inspectModule(path, source, fixtureFiles).issues]).toEqual([issue]);
});

it.each([
  [
    'a colocated test using its feature fixture',
    'src/features/stock-events/components/inventory.test.tsx',
    "import '../../../test-utils/inventory-writes';",
  ],
  [
    'a benchmark using test helpers and its feature fixtures',
    'src/features/requisitions/lib/performance.bench.ts',
    "import './fixtures/builders'; import '@/test-utils/inventory-writes';",
  ],
  [
    'a registry field using its package, utilities and UI adapters',
    'src/components/form/field.tsx',
    "import '@tanstack/react-form'; import '@/lib/utils'; import '@/components/ui/combobox';",
  ],
  [
    'the existing shared Auth edge through its relative path',
    'src/lib/session-scope.ts',
    "import '../features/auth/store/login-data';",
  ],
  [
    'a route composing features',
    'src/routes/account.tsx',
    "import '@/features/auth/store/login-data';",
  ],
  ['the UUID adapter', 'src/lib/random-id.ts', 'self.crypto.randomUUID();'],
  ['the connectivity adapter', 'src/lib/online.ts', 'navigator.onLine;'],
])('allows %s', (_case, path, source) => {
  expect([...inspectModule(path, source, fixtureFiles).issues]).toEqual([]);
});
