import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults, defineConfig } from 'vitest/config';

// Splits vendor packages into separate cached chunks so browsers don't re-download them when only app code changes.
const vendorChunks: Record<string, string[]> = {
  'react-vendor': ['react', 'react-dom'],
  'tanstack-vendor': ['@tanstack/react-router', '@tanstack/react-query'],
};

// Keep the eager form controls and their shared dependencies together after the source split.
const formFieldModules = [
  /\/src\/components\/form\/(?:choice-fields|date-field|field-frame|file-fields|form-fields|quantity-field|text-fields)\.tsx$/,
  /\/src\/components\/form\/(?:form-context|form-messages|tags)\.tsx?$/,
  /\/src\/components\/ui\/switch\.tsx$/,
  /\/node_modules\/@tanstack\/(?:pacer-lite|devtools-event-client|form-core|react-form)\//,
  /\/node_modules\/@tanstack\/store\/dist\/store\.js$/,
  /\/node_modules\/@base-ui\/react\/switch\//,
  /\/node_modules\/lucide-react\/dist\/esm\/icons\/(?:calendar|eye-off|file|paperclip|upload)\.mjs$/,
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  // Baked into asset URLs, so the prefix is a build input, not runtime config.
  const prefix = (env.VITE_BASE_PATH ?? '').replace(/^\/+|\/+$/g, '');
  const base = prefix ? `/${prefix}/` : '/';

  const target = env.VITE_API_PROXY_TARGET || 'http://localhost:8080';
  const backend = {
    target,
    agent: target.startsWith('https:')
      ? new HttpsAgent({ keepAlive: true })
      : new HttpAgent({ keepAlive: true }),
    changeOrigin: true,
    secure: false,
  };
  const proxy = { '/api': backend, '/localeSettings': backend };

  return {
    base,
    server: {
      port: env.VITE_FE_PORT ? Number(env.VITE_FE_PORT) : undefined,
      proxy,
    },
    preview: { proxy },
    // Resolves @/* path aliases defined in tsconfig.json (e.g. @/components/Button)
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      tanstackRouter({
        autoCodeSplitting: true,
        codeSplittingOptions: {
          splitBehavior: ({ routeId }) =>
            routeId.includes('/stock-management/') &&
            !routeId.includes('/physical-inventory_/$programId')
              ? [
                  ['loader'],
                  ['component'],
                  ['pendingComponent'],
                  ['errorComponent'],
                  ['notFoundComponent'],
                ]
              : undefined,
        },
        generatedRouteTree: './src/route-tree.gen.ts',
      }),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        manifest: false,
        workbox: {
          cacheId: 'openlmis-ui',
          globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.endsWith('/config.json'),
              handler: 'NetworkFirst',
              options: { cacheName: 'openlmis-ui-config', networkTimeoutSeconds: 3 },
            },
            {
              urlPattern: ({ url }) => /\/locales\/[^/]+\.json$/.test(url.pathname),
              handler: 'NetworkFirst',
              options: { cacheName: 'openlmis-ui-locales', networkTimeoutSeconds: 3 },
            },
          ],
        },
      }),
    ],
    test: {
      exclude: [...configDefaults.exclude, '**/.screenshots/**', 'tests/offline/**'],
      environment: 'happy-dom',
      environmentOptions: { happyDOM: { settings: { disableIframePageLoading: true } } },
      globals: true,
      setupFiles: ['./src/test-utils/setup.ts'],
      css: false,
      clearMocks: true,
      restoreMocks: true,
      testTimeout: 20_000,
      // Keep shared development machines responsive; CI uses Vitest's worker default.
      maxWorkers: process.env.CI ? undefined : '25%',
    },
    build: {
      rollupOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'forms',
                test: (id) => formFieldModules.some((pattern) => pattern.test(id)),
                includeDependenciesRecursively: false,
              },
              {
                name(id) {
                  for (const [chunk, pkgs] of Object.entries(vendorChunks)) {
                    if (pkgs.some((pkg) => id.includes(`/node_modules/${pkg}/`))) {
                      return chunk;
                    }
                  }
                  return null;
                },
              },
            ],
          },
        },
      },
    },
  };
});
