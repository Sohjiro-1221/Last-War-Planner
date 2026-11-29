# Last War Crystal Planner

Browser-only resource and event planner for Last War Survival.

## Architecture

Plain HTML, CSS and JavaScript. No framework, runtime dependencies, backend, database, credentials or external API. Calculations run locally in a Web Worker. Settings are stored in browser cookies; they do not sync between devices or domains. All image assets are local.

`dist/` is the complete production site. `scripts/preview.mjs` is an optional local preview server and is not deployed.

## Local use

With Node.js 22 or later, run `npm start`. No install or build step is required. Run `npm test` for the static-site audit and current planner regression checks.

## Deployment

GitHub Pages source: **GitHub Actions**. Pushes to `main` run checks and deploy only `dist/`. `dev` and pull requests run checks without publishing. Develop on `dev`, then merge reviewed changes into `main`.

Expected Pages address: https://meisnate12.github.io/last-war-crystal-planner/

The workflow follows [GitHub’s custom Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Permissions to deploy are limited to the deployment job.

## Custom domain

No domain is set. Relative asset and worker paths support both the repository Pages address and a custom domain. Configure a future domain in GitHub Settings → Pages and add the DNS records GitHub specifies. An Actions deployment uses the Pages domain setting; no domain is invented here. Settings saved on one origin will not automatically transfer to another.

## Assets and game rules

Game images were supplied by the user or copied locally from CPT Hedge; see `dist/assets/SOURCES.txt`. Game names and artwork belong to their respective owners. This is an unofficial planner.
