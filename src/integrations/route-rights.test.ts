import { readdirSync } from 'node:fs';
import { QueryClient } from '@tanstack/react-query';
import { isNotFound } from '@tanstack/react-router';
import { type ESTree, parseSync, Visitor } from 'vite';
import { expect, it, vi } from 'vitest';
import { canOpen, navWithinRights } from '@/components/app-shell/nav-access';
import { RIGHTS } from '@/features/auth/lib/rights';
import { router } from '@/integrations/tanstack-router';
import {
  getAppConfiguration,
  parseAppConfiguration,
  setAppConfiguration,
} from '@/lib/app-configuration';
import { isNavParent, LIVE_NAV_GROUPS } from '@/lib/config';
import { routeRights } from '@/lib/route-rights';
import type { LiveNavGroup } from '@/lib/types';

const openRoutes = new Set([
  '/home',
  '/profile',
  '/profile/',
  '/profile/roles',
  '/profile/notifications',
]);
const redirects = new Set([
  '/administration/rejection-reason-categories/$id',
  '/administration/rejection-reasons/$id',
]);
const { routesById, routesByPath } = router;
const getRoute = (to: string) => routesByPath[to as keyof typeof routesByPath];
const rightsFor = (to: string) => routeRights(getRoute(to));
const links = (groups: LiveNavGroup[]) =>
  groups.flatMap((group) =>
    group.items.flatMap((item) => (isNavParent(item) ? item.items : [item])),
  );

it('declares or inherits opening rights for every gated page', () => {
  const protectedRoutes = Object.values(routesById).filter((route) =>
    route.id.startsWith('/(protected)/_protected/'),
  );
  for (const route of protectedRoutes) {
    if (openRoutes.has(route.fullPath)) {
      expect(routeRights(route), route.id).toBeUndefined();
    } else if (redirects.has(route.fullPath)) {
      expect(route.options.beforeLoad, route.id).toBeTypeOf('function');
      expect(route.options.component, route.id).toBeUndefined();
    } else {
      expect(routeRights(route), route.id).toBeDefined();
    }
  }
});

it('resolves live menu links and account links to routes', () => {
  const livePaths = links(LIVE_NAV_GROUPS).map((link) => link.to);
  for (const to of [
    '/stock-management/adjustments',
    '/stock-management/issue',
    '/stock-management/receive',
  ]) {
    expect(livePaths).toContain(to);
  }
  for (const to of [...livePaths, '/profile', '/settings']) {
    expect(to && getRoute(to), to).toBeDefined();
    if (to && !openRoutes.has(to)) expect(rightsFor(to)?.length ?? 0, to).toBeGreaterThan(0);
  }
  expect(getRoute('/settings').fullPath).toBe('/settings/');
  expect(getRoute('/settings').options.staticData?.rights).toBeUndefined();
  expect(rightsFor('/settings')).toEqual([RIGHTS.systemSettingsManage]);
});

it('keeps removed screens out of live navigation', () => {
  const removed = new Set<string>([
    '/cce/inventory',
    '/administration/equipment-catalog',
    '/administration/one-network-integration',
    '/stock-management/unpack',
    '/stock-management/unpack/$programId',
    '/administration/products/$id/kit-unpack-list',
  ]);
  expect(links(LIVE_NAV_GROUPS).filter((link) => link.to && removed.has(link.to))).toEqual([]);
});

it('returns Not Found before looking up order access when Create Orders is disabled', async () => {
  const previous = getAppConfiguration();
  const client = new QueryClient();
  const fetch = vi.spyOn(client, 'fetchQuery');
  const route = routesByPath['/requisitions/create-orders'];
  const loader = route.options.loader;
  if (typeof loader !== 'function') throw new Error('Expected Create Orders loader');

  setAppConfiguration(
    parseAppConfiguration({ featureFlags: { SHOW_REQUISITION_LESS_ORDER: false } }),
  );
  try {
    await expect(
      loader({ context: { queryClient: client }, route } as Parameters<typeof loader>[0]),
    ).rejects.toSatisfy(isNotFound);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    setAppConfiguration(previous);
  }
});

it('filters the real menu and account links for no rights, some rights and all rights', () => {
  const visible = (rights: ReadonlySet<string> | undefined) =>
    links(
      navWithinRights(LIVE_NAV_GROUPS, rights, rightsFor, false, false, {
        SHOW_REQUISITION_LESS_ORDER: true,
      }),
    ).map((link) => link.to);

  expect(visible(undefined)).toEqual(['/home']);

  const none = new Set<string>();
  expect(visible(none)).toEqual(['/home']);
  expect(canOpen('/profile', none, rightsFor)).toBe(true);
  expect(canOpen('/settings', none, rightsFor)).toBe(false);

  const some = new Set([RIGHTS.usersManage, RIGHTS.facilityApprovedOrderablesManage]);
  expect(visible(some).sort()).toEqual([
    '/administration/products',
    '/administration/rejection-reason-categories',
    '/administration/rejection-reasons',
    '/administration/roles',
    '/administration/users',
    '/home',
  ]);
  expect(canOpen('/settings', some, rightsFor)).toBe(false);

  const all = new Set(Object.values(RIGHTS));
  expect(visible(all)).toEqual(links(LIVE_NAV_GROUPS).map((link) => link.to));
  expect(canOpen('/settings', all, rightsFor)).toBe(true);
});

const guardModules = new Map([
  ['requireRouteRights', '@/features/auth/lib/access'],
  ['loadStockEventPrograms', '@/routes/(protected)/-stock-event-program-picker'],
  ['loadStockEventEditor', '@/routes/(protected)/-stock-event-editor'],
  ['stockCardAccess', '@/routes/-stock-card-access'],
  ['loadBuqAccess', '@/routes/-buq-access'],
  ['loadApproveAccess', '@/routes/-buq-access'],
  ['loadNationalAccess', '@/routes/-buq-access'],
  ['loadNationalForecast', '@/routes/-buq-access'],
]);

function unwrap(node: ESTree.Node | null | undefined): ESTree.Node | undefined {
  switch (node?.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'TSTypeAssertion':
      return unwrap(node.expression);
    default:
      return node ?? undefined;
  }
}

function moduleBinding(program: ESTree.Program, name: string) {
  for (const statement of program.body) {
    const node = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (node?.type === 'FunctionDeclaration' && node.id?.name === name) return node;
    if (node?.type !== 'VariableDeclaration' || node.kind !== 'const') continue;
    const binding = node.declarations.find(
      ({ id }) => id.type === 'Identifier' && id.name === name,
    );
    if (binding) return unwrap(binding.init);
  }
}

function resolveModuleBinding(program: ESTree.Program, expression: ESTree.Node | undefined) {
  const seen = new Set<string>();
  let value = unwrap(expression);
  while (value?.type === 'Identifier') {
    if (seen.has(value.name)) return undefined;
    seen.add(value.name);
    value = moduleBinding(program, value.name);
  }
  return value;
}

function objectProperty(node: ESTree.Node | undefined, name: string) {
  if (
    node?.type !== 'ObjectExpression' ||
    node.properties.some((property) => property.type === 'SpreadElement' || property.computed)
  ) {
    return undefined;
  }
  for (const property of node.properties.toReversed()) {
    if (property.type !== 'Property') continue;
    if (
      (property.key.type === 'Identifier' && property.key.name === name) ||
      (property.key.type === 'Literal' && property.key.value === name)
    ) {
      return property.kind === 'init' ? unwrap(property.value) : undefined;
    }
  }
}

function bindNames(pattern: ESTree.ParamPattern, names: Set<string>) {
  switch (pattern.type) {
    case 'Identifier':
      names.add(pattern.name);
      break;
    case 'ObjectPattern':
      for (const property of pattern.properties)
        bindNames(property.type === 'Property' ? property.value : property, names);
      break;
    case 'ArrayPattern':
      for (const element of pattern.elements) if (element) bindNames(element, names);
      break;
    case 'AssignmentPattern':
      bindNames(pattern.left, names);
      break;
    case 'RestElement':
      bindNames(pattern.argument, names);
      break;
  }
}

function bindDeclaration(statement: ESTree.Node | null, names: Set<string>) {
  if (statement?.type === 'VariableDeclaration') {
    for (const { id } of statement.declarations) bindNames(id, names);
  } else if (
    (statement?.type === 'FunctionDeclaration' || statement?.type === 'ClassDeclaration') &&
    statement.id
  ) {
    names.add(statement.id.name);
  } else if (statement?.type === 'ImportDeclaration') {
    for (const specifier of statement.specifiers) names.add(specifier.local.name);
  }
}

function visitLoaderStatements(
  body: ESTree.Program['body'],
  checks: {
    await?: () => void;
    return?: () => void;
    waiting?: (expression: ESTree.Node | null) => void;
    declaration?: (node: ESTree.Node) => void;
    catchBinding?: (pattern: ESTree.ParamPattern) => void;
  },
) {
  const firstExit = (statements: ESTree.Program['body']) =>
    statements.find((node) => node.type === 'ReturnStatement' || node.type === 'ThrowStatement')
      ?.end ?? Infinity;
  const blockEnds = checks.waiting ? [firstExit(body)] : [];
  let nested = 0;
  const enterFunction = () => {
    nested += 1;
  };
  const exitFunction = () => {
    nested -= 1;
  };
  new Visitor({
    BlockStatement(node) {
      if (checks.waiting)
        blockEnds.push(Math.min(blockEnds.at(-1) ?? Infinity, firstExit(node.body)));
    },
    'BlockStatement:exit'() {
      if (checks.waiting) blockEnds.pop();
    },
    ArrowFunctionExpression: enterFunction,
    'ArrowFunctionExpression:exit': exitFunction,
    FunctionDeclaration(node) {
      if (!nested) checks.declaration?.(node);
      enterFunction();
    },
    'FunctionDeclaration:exit': exitFunction,
    FunctionExpression: enterFunction,
    'FunctionExpression:exit': exitFunction,
    AwaitExpression({ argument }) {
      if (nested) return;
      checks.await?.();
      if (argument.start < (blockEnds.at(-1) ?? Infinity)) checks.waiting?.(argument);
    },
    ForOfStatement(node) {
      if (!nested && node.await) checks.await?.();
    },
    ReturnStatement({ argument }) {
      if (nested) return;
      checks.return?.();
      if (argument && argument.start < (blockEnds.at(-1) ?? Infinity)) checks.waiting?.(argument);
    },
    ClassDeclaration(node) {
      if (!nested) checks.declaration?.(node);
    },
    VariableDeclaration(node) {
      if (!nested) checks.declaration?.(node);
    },
    CatchClause({ param }) {
      if (!nested && param) checks.catchBinding?.(param);
    },
  }).visit({ type: 'Program', sourceType: 'module', body, start: 0, end: 0, hashbang: null });
}

function directGuard(
  value: ESTree.Node | null | undefined,
  isGuardName: (name: string) => boolean,
) {
  const call = unwrap(value);
  return (
    call?.type === 'CallExpression' &&
    !call.optional &&
    call.callee.type === 'Identifier' &&
    isGuardName(call.callee.name)
  );
}

function promiseCall(value: ESTree.Node | null | undefined, method: string) {
  const call = unwrap(value);
  if (call?.type !== 'CallExpression' || call.optional || call.arguments.length !== 1) return;
  const { callee } = call;
  if (
    callee.type === 'MemberExpression' &&
    !callee.optional &&
    !callee.computed &&
    callee.property.type === 'Identifier' &&
    callee.property.name === method
  ) {
    return { receiver: callee.object, argument: unwrap(call.arguments[0]) };
  }
}

function joinedPromises(value: ESTree.Node | null | undefined, shadowed: ReadonlySet<string>) {
  const join = promiseCall(value, 'all');
  if (
    join?.receiver.type === 'Identifier' &&
    join.receiver.name === 'Promise' &&
    !shadowed.has('Promise') &&
    join.argument?.type === 'ArrayExpression'
  ) {
    return join.argument.elements;
  }
  return [];
}

function guardInResult(
  value: ESTree.Node | null | undefined,
  isGuardName: (name: string) => boolean,
  shadowed: ReadonlySet<string>,
): boolean {
  return (
    directGuard(value, isGuardName) ||
    joinedPromises(value, shadowed).some((entry) => guardInResult(entry, isGuardName, shadowed))
  );
}

function pinnedGuardInResult(
  value: ESTree.Node | null,
  isGuardName: (name: string) => boolean,
  shadowed: ReadonlySet<string>,
  shape: GuardException['shape'],
) {
  if (shape === 'then') return directGuard(promiseCall(value, 'then')?.receiver, isGuardName);
  if (shape === 'joined-then') {
    return joinedPromises(value, shadowed).some((entry) =>
      directGuard(promiseCall(entry, 'then')?.receiver, isGuardName),
    );
  }
  if (shape === 'joined-catch') {
    return joinedPromises(promiseCall(value, 'catch')?.receiver, shadowed).some((entry) =>
      directGuard(entry, isGuardName),
    );
  }
  return guardInResult(value, isGuardName, shadowed);
}

function waitsForCanonicalGuard(
  body: ESTree.Node,
  isGuard: (value: ESTree.Node | undefined) => boolean,
) {
  if (body.type !== 'BlockStatement') {
    const value = unwrap(body);
    return isGuard(value?.type === 'AwaitExpression' ? value.argument : value);
  }

  for (const statement of body.body) {
    if (statement.type === 'ReturnStatement') {
      const value = unwrap(statement.argument);
      return isGuard(value?.type === 'AwaitExpression' ? value.argument : value);
    }
    if (statement.type === 'VariableDeclaration') {
      for (const declaration of statement.declarations) {
        const value = unwrap(declaration.init);
        if (value?.type === 'AwaitExpression' && isGuard(value.argument)) return true;
        if (hasEarlierAwaitOrReturn({ ...statement, declarations: [declaration] })) return false;
      }
    } else {
      const value = statement.type === 'ExpressionStatement' && unwrap(statement.expression);
      if (value && value.type === 'AwaitExpression' && isGuard(value.argument)) return true;
      if (hasEarlierAwaitOrReturn(statement)) return false;
    }
  }
  return false;
}

type Guard = readonly [name: string, module: string];
type GuardException = {
  guard: Guard;
  reason: string;
  shape?: 'then' | 'joined-then' | 'joined-catch';
};

function loaderGuardChecks(
  loader: ESTree.Node | undefined,
  program: ESTree.Program,
  exception: GuardException | undefined,
) {
  if (
    (loader?.type !== 'ArrowFunctionExpression' &&
      loader?.type !== 'FunctionExpression' &&
      loader?.type !== 'FunctionDeclaration') ||
    !loader.body
  ) {
    return { loaderResolved: false, waitsForRights: false, waitsForPinnedGuard: false };
  }

  const pinnedGuard = exception?.guard;
  const moduleNames = new Set<string>();
  const namedImports = new Map<string, string>();
  for (const statement of program.body) {
    bindDeclaration(
      statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement,
      moduleNames,
    );
    if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue;
    for (const specifier of statement.specifiers) {
      if (
        specifier.type === 'ImportSpecifier' &&
        specifier.importKind !== 'type' &&
        specifier.imported.type === 'Identifier' &&
        specifier.imported.name === specifier.local.name
      ) {
        namedImports.set(specifier.local.name, statement.source.value);
      }
    }
  }

  const shadowed = new Set<string>();
  if (moduleNames.has('Promise')) shadowed.add('Promise');
  for (const parameter of loader.params) bindNames(parameter, shadowed);
  if (loader.type !== 'ArrowFunctionExpression' && loader.id) shadowed.add(loader.id.name);

  const localNames = new Set<string>();
  const waited: ESTree.Node[] = [];
  if (loader.body.type === 'BlockStatement') {
    for (const statement of loader.body.body) bindDeclaration(statement, shadowed);
    visitLoaderStatements(loader.body.body, {
      declaration(node) {
        if (node.type === 'VariableDeclaration' && node.kind === 'var')
          bindDeclaration(node, shadowed);
        if (pinnedGuard) bindDeclaration(node, localNames);
      },
      catchBinding: pinnedGuard ? (pattern) => bindNames(pattern, localNames) : undefined,
      waiting: pinnedGuard
        ? (value) => {
            if (value) waited.push(value);
          }
        : undefined,
    });
  } else {
    const value = unwrap(loader.body);
    if (value) waited.push(value.type === 'AwaitExpression' ? value.argument : value);
  }

  const waitsForRights = waitsForCanonicalGuard(loader.body, (value) => {
    const expression = unwrap(value);
    return (
      expression?.type === 'CallExpression' &&
      guardInResult(
        expression,
        (name) =>
          !shadowed.has(name) &&
          guardModules.has(name) &&
          guardModules.get(name) === namedImports.get(name),
        shadowed,
      ) &&
      !hasEarlierAwaitOrReturn({
        type: 'ExpressionStatement',
        expression,
        start: expression.start,
        end: expression.end,
      })
    );
  });
  const pinnedScope = new Set([...localNames, ...shadowed]);
  const waitsForPinnedGuard =
    !!pinnedGuard &&
    namedImports.get(pinnedGuard[0]) === pinnedGuard[1] &&
    !pinnedScope.has(pinnedGuard[0]) &&
    waited.some((value) =>
      pinnedGuardInResult(value, (name) => name === pinnedGuard[0], pinnedScope, exception?.shape),
    );

  return { loaderResolved: true, waitsForRights, waitsForPinnedGuard };
}

function hasEarlierAwaitOrReturn(statement: ESTree.Program['body'][number]) {
  let bypassesGuard = false;
  const bypass = () => {
    bypassesGuard = true;
  };
  visitLoaderStatements([statement], { await: bypass, return: bypass });
  return bypassesGuard;
}

function inspectRouteSource(path: string, source: string) {
  const { program, errors } = parseSync(path, source);
  expect(errors, path).toEqual([]);

  const route = moduleBinding(program, 'Route');
  const registration = route?.type === 'CallExpression' ? route.callee : undefined;
  const routePath =
    registration?.type === 'CallExpression' &&
    registration.callee.type === 'Identifier' &&
    registration.callee.name === 'createFileRoute'
      ? registration.arguments[0]
      : undefined;
  const id =
    routePath?.type === 'Literal' && typeof routePath.value === 'string'
      ? routePath.value
      : undefined;
  const resolveBinding = (node: ESTree.Node | undefined) => resolveModuleBinding(program, node);
  const options = resolveBinding(route?.type === 'CallExpression' ? route.arguments[0] : undefined);
  const loader = objectProperty(options, 'loader');
  const entry = resolveBinding(loader ?? objectProperty(options, 'beforeLoad'));
  const handler = loader && resolveBinding(objectProperty(entry, 'handler'));
  const guards = loaderGuardChecks(
    id ? (handler ?? entry) : undefined,
    program,
    id ? exceptions.get(id) : undefined,
  );

  let usesInlineRights = false;
  new Visitor({
    CallExpression({ callee }) {
      if (callee.type === 'Identifier')
        usesInlineRights ||= callee.name === 'requireRight' || callee.name === 'requirePermissions';
    },
  }).visit(program);
  return { id, ...guards, usesInlineRights };
}

const guardImport = "import { requireRouteRights } from '@/features/auth/lib/access';";
const canonicalRegistration =
  'Register the loader in the canonical form using inline options or module-level const bindings and a local function.';

it.each([
  ['as const', '(OPTIONS as const)'],
  ['satisfies', '(OPTIONS satisfies RouteOptions)'],
  ['non-null assertion', '(OPTIONS)!'],
  ['parentheses', '(OPTIONS)'],
])('credits route options wrapped with %s', (_name, options) => {
  const source = `${guardImport}
    export const Route = createFileRoute('/example')(${options.replace(
      'OPTIONS',
      '{ loader: () => requireRouteRights(queryClient, route) }',
    )});
  `;
  expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(true);
});

it.each([
  [
    'options bound with satisfies',
    `const options = { loader: () => requireRouteRights(queryClient, route) } satisfies object;
     const config = (options as typeof options)!;
     export const Route = createFileRoute('/example')(config);`,
  ],
  [
    'a const alias to the loader function',
    `async function loadOpeningRights() { await requireRouteRights(queryClient, route); }
     const loader = loadOpeningRights;
     export const Route = createFileRoute('/example')({ loader });`,
  ],
  [
    'const handler and loader aliases',
    `const loadOpeningRights = () => requireRouteRights(queryClient, route);
     const handler = (loadOpeningRights)!;
     const entry = { handler } as const;
     const loader = entry;
     export const Route = createFileRoute('/example')({ loader });`,
  ],
])('resolves %s', (_name, routeSource) => {
  expect(inspectRouteSource('route.tsx', `${guardImport}\n${routeSource}`).waitsForRights).toBe(
    true,
  );
});

it.each([
  ['mutable options', 'let options = { loader: open };', 'options'],
  ['mutable loaders', 'var loader = open;', '{ loader }'],
  ['imported bindings', "import { options } from './other';", 'options'],
  ['computed loader keys', '', "{ ['loader']: open }"],
  ['spread route options', '', '{ ...extras, loader: open }'],
  ['spread object handlers', '', '{ loader: { ...extras, handler: open } }'],
  ['const alias cycles', 'const a = b; const b = a;', '{ loader: a }'],
])('rejects loader registration through %s', (_name, declarations, options) => {
  const source = `${guardImport}
    const open = () => requireRouteRights(queryClient, route);
    ${declarations}
    export const Route = createFileRoute('/example')(${options});
  `;
  const { loaderResolved, waitsForRights, waitsForPinnedGuard } = inspectRouteSource(
    'route.tsx',
    source,
  );
  expect(loaderResolved || waitsForRights || waitsForPinnedGuard).toBe(false);
});

it('cannot resolve a re-exported route registration', () => {
  const { id, loaderResolved } = inspectRouteSource(
    'route.tsx',
    "export { Route } from './other';",
  );
  expect(id).toBeUndefined();
  expect(loaderResolved).toBe(false);
});

it.each([
  ['an awaited top-level guard', 'async () => { await requireRouteRights(queryClient, route); }'],
  ['a directly returned guard', '() => requireRouteRights(queryClient, route)'],
  ['a guard returned from a block', '() => { return requireRouteRights(queryClient, route); }'],
  [
    'a guard awaited in Promise.all',
    'async () => { const [access] = await Promise.all([requireRouteRights(queryClient, route), loadData()]); return access; }',
  ],
  [
    'a guard in a returned Promise.all',
    '() => Promise.all([requireRouteRights(queryClient, route), loadData()])',
  ],
  [
    'an awaited guard in an object-form handler',
    '{ async handler() { await requireRouteRights(queryClient, route); } }',
  ],
  [
    'an asserted object-form handler',
    '{ handler: () => requireRouteRights(queryClient, route) } as const',
  ],
  [
    'a destructured guard result before other awaited work',
    `async () => {
      const { rights } = await requireRouteRights(queryClient, route);
      await loadData(rights).catch(recover);
    }`,
  ],
])('credits %s', (_name, loader) => {
  const source = `${guardImport}
    export const Route = createFileRoute('/example')({ loader: ${loader} });
  `;
  expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(true);
});

it('credits a separately declared object-form loader', () => {
  const source = `${guardImport}
    const loader = { handler: () => requireRouteRights(queryClient, route) };
    export const Route = createFileRoute('/example')({ loader });
  `;
  expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(true);
});

it('credits a shorthand handler with a top-level const binding', () => {
  const source = `${guardImport}
    const handler = async () => { await requireRouteRights(queryClient, route); };
    export const Route = createFileRoute('/example')({ loader: { handler } });
  `;
  expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(true);
});

it.each(['loader: open', 'loader: { handler: open }'])(
  'credits a named function in %s',
  (entry) => {
    const source = `${guardImport}
    async function open() { await requireRouteRights(queryClient, route); }
    export const Route = createFileRoute('/example')({ ${entry} });
  `;
    expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(true);
  },
);

it('rejects a guard in an unrelated module function', () => {
  const source = `${guardImport}
    async function unrelated() { await requireRouteRights(queryClient, route); }
    function open() { return loadData(); }
    export const Route = createFileRoute('/example')({ loader: open });
  `;
  expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(false);
});

it.each([
  [
    'a discarded guard call',
    'async () => { void requireRouteRights(queryClient, route); await loadData(); }',
  ],
  [
    'a guard in an uncalled nested function',
    `async () => {
      async function unused() { await requireRouteRights(queryClient, route); }
      return loadData();
    }`,
  ],
  [
    'an awaited local helper shadowing the imported guard',
    `async () => {
      const requireRouteRights = () => loadData();
      await requireRouteRights();
    }`,
  ],
  [
    'a loop-local helper shadowing a guard',
    `async () => {
      for (const requireRouteRights of [loadData]) await requireRouteRights();
    }`,
  ],
  [
    'a function-scoped var shadowing a guard',
    `async () => {
      if (ready) { var requireRouteRights = loadData; }
      await requireRouteRights();
    }`,
  ],
  [
    'a reassigned guard alias',
    `async () => {
      let checkAccess = requireRouteRights;
      checkAccess = loadData;
      await checkAccess();
    }`,
  ],
  [
    'a guard after another await',
    'async () => { await loadData(); return requireRouteRights(queryClient, route); }',
  ],
  [
    'a guard after a conditional early return',
    'async () => { if (ready) return loadData(); await requireRouteRights(queryClient, route); }',
  ],
  [
    'a guard argument that awaits first',
    'async () => { await requireRouteRights(await getClient(), route); }',
  ],
  [
    'a fulfillment callback that returns the guard',
    '() => loadContext().then((ctx) => requireRouteRights(ctx.queryClient, ctx.route))',
  ],
  [
    'a then chain attached to the guard',
    '() => requireRouteRights(queryClient, route).then(loadData)',
  ],
  [
    'a catch chain attached to the guard',
    'async () => { await requireRouteRights(queryClient, route).catch(recover); }',
  ],
  [
    'a guard in a catch-wrapped Promise.all with a fallback',
    'async () => { const result = (await Promise.all([requireRouteRights(queryClient, route), loadData()]).catch(recover)) ?? []; return result; }',
  ],
  ['a Promise.all without a guard', '() => Promise.all([loadData()])'],
  [
    'a guard in a nested function inside Promise.all',
    'async () => { await Promise.all([() => requireRouteRights(queryClient, route), loadData()]); }',
  ],
  [
    'a group with an earlier await inside its arguments',
    'async () => { await Promise.all([await loadData(), requireRouteRights(queryClient, route)]); }',
  ],
  [
    'a guard in a shadowed Promise.all',
    'async (Promise) => { await Promise.all([requireRouteRights(queryClient, route)]); }',
  ],
  [
    'a conditional guard in a block',
    'async () => { if (ready) { await requireRouteRights(queryClient, route); } }',
  ],
])('rejects %s', (_name, loader) => {
  const source = `${guardImport}
    export const Route = createFileRoute('/example')({ loader: ${loader} });
  `;
  expect(inspectRouteSource('route.tsx', source).waitsForRights).toBe(false);
});

const routeRightsGuard = ['requireRouteRights', '@/features/auth/lib/access'] as const;
const requisitionViewGuard = [
  'requireRequisitionViewWithDevice',
  '@/routes/-requisition-access',
] as const;
const exceptions = new Map<string, GuardException>([
  [
    '/(protected)/_protected/administration/requisition-templates_/$id',
    {
      guard: routeRightsGuard,
      reason: 'Checks rights with the template and programs reads inside the not-found conversion.',
    },
  ],
  [
    '/(protected)/_protected/administration/supervisory-nodes_/$id',
    {
      shape: 'joined-then',
      guard: routeRightsGuard,
      reason:
        'Checks rights in parallel with the node read and starts lookups as soon as access resolves.',
    },
  ],
  [
    '/(protected)/_protected/offline-events',
    {
      guard: routeRightsGuard,
      reason:
        'Allows device recovery and applies the guard conditionally after checking permissions and local events.',
    },
  ],
  [
    '/(protected)/_protected/requisitions/approve',
    {
      guard: routeRightsGuard,
      reason: 'Hydrates offline requisition access before checking approval rights.',
    },
  ],
  [
    '/(protected)/_protected/requisitions/approve_/batch',
    {
      guard: routeRightsGuard,
      reason: 'Hydrates offline requisition access before checking batch approval rights.',
    },
  ],
  [
    '/(protected)/_protected/requisitions/create-orders_/$orderIds',
    {
      shape: 'then',
      guard: routeRightsGuard,
      reason:
        'Throws not-found synchronously before checking rights and preserves cached batch handling.',
    },
  ],
  [
    '/(protected)/_protected/requisitions/view',
    {
      guard: requisitionViewGuard,
      reason: 'Checks requisition-scoped grants and allows access from device copies.',
    },
  ],
  [
    '/(protected)/_protected/requisitions/view_/$requisitionId',
    {
      shape: 'joined-catch',
      guard: requisitionViewGuard,
      reason:
        'Checks access to the selected requisition with supervision and device recovery support.',
    },
  ],
  [
    '/(protected)/_protected/stock-management/stock-on-hand_/$stockCardId',
    {
      shape: 'joined-catch',
      guard: routeRightsGuard,
      reason:
        'Checks rights in parallel with the stock card read and discards results after a user change.',
    },
  ],
  [
    '/(protected)/_protected/stock-management/transaction-history_/$eventId',
    {
      shape: 'joined-catch',
      guard: routeRightsGuard,
      reason:
        'Checks rights in parallel with the event and time-zone reads and discards results after a user change.',
    },
  ],
  [
    '/(protected)/_protected/stock-management/transaction-history_/$eventId_/reverse',
    {
      guard: routeRightsGuard,
      reason: 'Catches a guard denial only to discard the navigation when the user has changed.',
    },
  ],
]);

it.each([
  ['an awaited guard', 'if (online) await requireRouteRights(queryClient, route);', true],
  ['a discarded guard', 'void requireRouteRights(queryClient, route);', false],
  [
    'a guard with a swallowed denial',
    'await requireRouteRights(queryClient, route).catch(() => undefined);',
    false,
  ],
  [
    'an uncalled helper',
    'async function unused() { await requireRouteRights(queryClient, route); }',
    false,
  ],
  [
    'a shadowed guard',
    '{ const requireRouteRights = loadData; await requireRouteRights(); }',
    false,
  ],
  ['an unreachable guard', 'return; await requireRouteRights(queryClient, route);', false],
])('pins the listed offline exception to %s', (_name, body, expected) => {
  const source = `${guardImport}
    export const Route = createFileRoute('/(protected)/_protected/offline-events')({
      loader: async () => { ${body} },
    });
  `;
  const { waitsForRights, waitsForPinnedGuard } = inspectRouteSource('route.tsx', source);
  expect(waitsForRights).toBe(false);
  expect(waitsForPinnedGuard).toBe(expected);
});

function checkRouteInventory(sources: Record<string, string>, files: string[]) {
  expect(files.length, 'protected routes on disk').toBeGreaterThan(0);
  expect(Object.keys(sources), 'protected route sources discovered').toHaveLength(files.length);
  expect(Object.keys(sources).sort()).toEqual(
    files.map((file) => `/src/routes/(protected)/${file}`).sort(),
  );
}

it('rejects an empty glob when protected route files exist', () => {
  expect(() => checkRouteInventory({}, ['_protected.example.tsx'])).toThrow(
    'protected route sources discovered',
  );
});

it('checks route rights in each route that declares them', () => {
  const sources = import.meta.glob<string>('/src/routes/\\(protected\\)/_protected.*.tsx', {
    eager: true,
    query: '?raw',
    import: 'default',
  });
  const files = readdirSync('src/routes/(protected)', {
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && /^_protected\..*\.tsx$/.test(entry.name))
    .map((entry) => entry.name);
  checkRouteInventory(sources, files);

  const usedExceptions = new Set<string>();
  for (const [path, source] of Object.entries(sources)) {
    const { id, loaderResolved, waitsForRights, waitsForPinnedGuard, usesInlineRights } =
      inspectRouteSource(path, source);
    const route = id && routesById[id as keyof typeof routesById];
    expect
      .soft(Boolean(route), `${path} has no registered route for ${id}. ${canonicalRegistration}`)
      .toBe(true);
    expect.soft(usesInlineRights, `${path} uses inline rights`).toBe(false);
    if (route && route.options.staticData?.rights !== undefined) {
      if (!loaderResolved) {
        expect
          .soft(loaderResolved, `${path} has an unresolved loader. ${canonicalRegistration}`)
          .toBe(true);
        continue;
      }
      const exception = exceptions.get(route.id);
      if (exception && !waitsForRights) usedExceptions.add(route.id);
      expect
        .soft(
          waitsForRights || waitsForPinnedGuard,
          exception
            ? `${path} must still await or return ${exception.guard[0]}. ${exception.reason}`
            : `${path} must await a top-level route guard first or return it directly, alone or in Promise.all`,
        )
        .toBe(true);
    }
  }
  expect
    .soft([...usedExceptions].sort(), 'exceptions used by protected loaders')
    .toEqual([...exceptions.keys()].sort());
});

it.each([
  ['/administration/manage-buq', [RIGHTS.manageBuq], RIGHTS.reportsView],
  ['/administration/report-categories', [RIGHTS.reportCategoriesManage], RIGHTS.reportsView],
  ['/administration/reports', [RIGHTS.reportsManage], RIGHTS.reportsView],
  ['/administration/service-accounts', [RIGHTS.serviceAccountsManage], RIGHTS.usersManage],
  ['/administration/facility-types', [RIGHTS.facilitiesManage], RIGHTS.usersManage],
  ['/administration/facilities', [RIGHTS.facilitiesManage], RIGHTS.usersManage],
  ['/administration/programs', [RIGHTS.programsManage], RIGHTS.requisitionTemplatesManage],
  ['/administration/roles', [RIGHTS.usersManage], RIGHTS.userRolesManage],
  [
    '/administration/products',
    [RIGHTS.orderablesManage, RIGHTS.facilityApprovedOrderablesManage],
    RIGHTS.usersManage,
  ],
  ['/buq/create', [RIGHTS.createForecasting, RIGHTS.authorizeForecasting], RIGHTS.prepareBuq],
  [
    '/administration/valid-destinations',
    [RIGHTS.stockDestinationsManage],
    RIGHTS.stockSourcesManage,
  ],
  ['/administration/valid-sources', [RIGHTS.stockSourcesManage], RIGHTS.stockDestinationsManage],
  ['/administration/reasons', [RIGHTS.stockCardLineItemReasonsManage], RIGHTS.stockAdjust],
  ['/administration/system-notifications', [RIGHTS.systemNotificationsManage], RIGHTS.usersManage],
  ['/administration/lots', [RIGHTS.lotsManage], RIGHTS.orderablesManage],
  ['/reports', [RIGHTS.reportsView], RIGHTS.usersManage],
  ['/stock-management/adjustments', [RIGHTS.stockAdjust], RIGHTS.stockCardsView],
  ['/stock-management/issue', [RIGHTS.stockAdjust], RIGHTS.stockCardsView],
  ['/stock-management/receive', [RIGHTS.stockAdjust], RIGHTS.stockCardsView],
  ['/stock-management/physical-inventory', [RIGHTS.stockInventoriesEdit], RIGHTS.stockCardsView],
  [
    '/orders/fulfillment/$orderId',
    [RIGHTS.shipmentsView, RIGHTS.shipmentsEdit, RIGHTS.ordersView],
    RIGHTS.stockCardsView,
  ],
] as const)('matches the opening rights for %s', (to, allowed, denied) => {
  for (const right of allowed) expect(canOpen(to, new Set([right]), rightsFor)).toBe(true);
  expect(canOpen(to, new Set([denied]), rightsFor)).toBe(false);
});
