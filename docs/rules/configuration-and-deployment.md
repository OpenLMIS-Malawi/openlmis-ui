# Configuration and deployment

### Deployment and the base path

The app runs beside legacy under `/v2`, routed by Consul KV. See the
[deployment guide](../deployment/deployment.md).

- Never hardcode an absolute path to a `public/` asset. Use
  `` `${import.meta.env.BASE_URL}olmis.png` ``; `BASE_URL` ends in `/`. Vite rewrites HTML
  assets but leaves TS/TSX string literals unchanged.
- `VITE_BASE_PATH` is a build input, compiled into asset URLs. Router `basepath`, i18next
  `loadPath`, assets and new app URLs must derive from `import.meta.env.BASE_URL`, never
  assume `/`. The shared API remains at `/api`; see Environment Variables.
- Some servers use plain HTTP. Use `randomId()` (`src/lib/random-id.ts`), never
  `crypto.randomUUID()`, which insecure pages lack. `isSecureOrigin` (`src/lib/secure-context.ts`)
  keeps device drafts and offline services off there; stock events post directly.

### pnpm settings

pnpm is pinned by `packageManager` in `package.json`. Put settings such as `allowBuilds`
(formerly `onlyBuiltDependencies`) in `pnpm-workspace.yaml`, not a `pnpm` key in
`package.json`. pnpm 12 rejects unrecognized workspace settings.

## App configuration

- Load branding, theme and flags from `GET /api/appConfiguration` before first render
  (`src/lib/app-configuration.ts`). Cache in localStorage; slow/missing servers fall back to
  cache, then defaults. `startApplyingAppConfiguration()` (`src/lib/apply-app-configuration.ts`)
  synchronizes title, favicon, preset tokens and light/dark class.
- `SYSTEM_SETTINGS` is off by default while the released backend lacks the endpoint.
  It is `deploymentOnly`, read solely from `config.json`, excluded from `ADMIN_FLAG_KEYS`
  so admins cannot disable Settings there. Dev also needs `public/config.json` to enable it.
  With it off, boot skips `GET /api/appConfiguration` and keeps the cached configuration.
- Deployment-name messages use `{appName}` and `useAppName()`, never hardcoded "OpenLMIS".
  References to the platform, such as "Powered by OpenLMIS", keep that name.
- Appearance uses `src/lib/appearance.ts`, never next-themes. Store user choice under `theme`;
  without a choice use the admin default. Read through `useResolvedAppearance()`.
- Settings tabs save with `useConfigurationSave`
  (`src/features/system-settings/hooks/use-configuration-save.ts`), retaining the draft's
  starting version. Refetches under edits cause conflicts instead of silent overwrites;
  preserve server-stored portions of multi-step saves.
- Read flags through `useFlag(key)` or `getFlag(key)` outside React. Precedence:
  administrator, deployment `config.json`, code default. `getDeploymentFlags()` has no
  `import.meta.env` fallback; dev gets defaults/admin values unless config supplies flags.
- `deploymentOnly` flags ignore administrator values and use deployment `config.json` or the
  code default. `CATCHMENT_POPULATION_CALC_AUTO` defaults off and must match the referencedata backend.

To add a flag, add its type/default/message keys to `FEATURE_FLAGS` (`src/lib/feature-flags.ts`)
and every locale; add its template entry in `docker/config.json.template`, export and
`envsubst` name in `docker/entrypoint.sh`, and variable in `docker-compose.yml`.

## Environment Variables

See `.env.example` and [README.md](../../README.md#environment-variables).

- Keep `VITE_API_BASE_URL` root-absolute (`/api`), shared with legacy outside the app prefix.
- `VITE_BASE_PATH` is compiled at build time; follow the base-path rules above.
- Per-environment settings use `src/lib/runtime-config.ts`, reading `config.json` written
  at container startup so one image works everywhere. OAuth credentials, the legacy UI address,
  default Issue and Receive reasons and both kit unpack reason ids fall back to `import.meta.env` for dev; feature flags
  deliberately do not.
  Never rely on build-time `import.meta.env` for deployment-varying runtime settings.
