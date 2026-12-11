# OpenLMIS Malawi UI

The new OpenLMIS UI for Malawi. It is the
[core OpenLMIS UI](https://github.com/OpenLMIS/openlmis-ui) plus Malawi's changes, served under
`/v2` beside the current Malawi UI. The interface defaults to the Malawi OpenLMIS name, the
Malawi coat of arms and the teal theme. The browser tab uses the OpenLMIS icon.

- **Core repo:** [OpenLMIS/openlmis-ui](https://github.com/OpenLMIS/openlmis-ui) (`upstream`)
- **Image:** [`openlmismw/openlmis-ui`](https://hub.docker.com/r/openlmismw/openlmis-ui)
- **Version:** `project.properties`
- **Checks:** GitHub Actions on every pull request and `master` push
- **Image builds:** Malawi's Jenkins, job "[New UI] OpenLMIS Malawi UI"

## Set up

```bash
git clone https://github.com/OpenLMIS-Malawi/openlmis-ui.git
cd openlmis-ui
git remote add upstream https://github.com/OpenLMIS/openlmis-ui.git
cp .env.example .env
pnpm install
pnpm dev
```

Requires Node 24 (`.nvmrc`) and pnpm 12. Point `VITE_API_PROXY_TARGET` and
`VITE_LEGACY_UI_URL` in `.env` at a Malawi server to work against its data.

## Make a change

- **Fixes and features for every country** go to [core](https://github.com/OpenLMIS/openlmis-ui)
  first, then reach Malawi through a core update.
- **Malawi-only changes**, such as branding, go here as a pull request to `master`.

## Update from core

```bash
git fetch upstream
git checkout -b chore/sync-core origin/master
git merge upstream/master
git push -u origin chore/sync-core
```

Open a pull request and merge it with **Create a merge commit**, never squash or rebase, so
the next update only brings new core commits. On conflicts, keep Malawi's `version` and
`projectName` in `project.properties`, the image and credentials in `Jenkinsfile`, and this
README.

## Build and release

GitHub Actions runs lint, tests and the build on every pull request. Every `master` build on
Jenkins pushes `openlmismw/openlmis-ui:<version>`; pull request builds only build. Malawi
versions are independent of core: bump `version` in `project.properties` to release, and note
the core version it is built on.

## More

The core [README](https://github.com/OpenLMIS/openlmis-ui#readme) covers environment
variables, scripts and offline testing. [AGENTS.md](AGENTS.md) holds the coding rules and
[docs/](docs/README.md) the user and deployment guides.
