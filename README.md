# Last War Crystal Planner

Browser-only resource and event planner for Last War Survival.

## Planner

Use the [live planner](https://www.lastwarplanner.com/). To report a bug or suggest a feature, use the links in the planner footer or open [GitHub Issues](https://github.com/Sohjiro-1221/Last-War-Planner/issues/new/choose).

For an incorrect timeline, use **Export Settings & Timeline** in the footer after building the plan, then attach the JSON file to the bug report.

## Architecture

The planner uses plain HTML, CSS, and JavaScript. Calculations run in a browser Web Worker without a backend. Settings are stored in browser cookies and stay with the device and domain that saved them.

`dist/` contains the complete site. Local preview and release tooling live in `scripts/`, and regression checks live in `tests/`.

## Local use

With Node.js 22 or later, run `npm start`. In Windows PowerShell, use `npm.cmd start` if its script policy blocks the regular launcher. No install or build step is required. Run `npm test` for the static-site audit and planner regression checks.

## Deployment

- `main` publishes the production site at [www.lastwarplanner.com](https://www.lastwarplanner.com/) through GitHub Pages.
- `dev` publishes the development preview at [dev.lastwarplanner.com](https://dev.lastwarplanner.com/) through the [dev hosting repository](https://github.com/Sohjiro-1221/Last-War-Planner-Dev).
- Use **Promote Dev to Main** in GitHub Actions to test and release the changes from `dev`.

## Assets and game rules

Game images were supplied by the user or copied locally from CPT Hedge; see `dist/assets/SOURCES.txt`. Game names and artwork belong to their respective owners. This is an unofficial planner.
