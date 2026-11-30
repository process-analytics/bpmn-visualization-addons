# Task: set up mutation testing for packages/addons

- **Written with**: Claude Code (Claude Opus 5.5)
- **Date**: 2026-11-30

## Scope

- Propose 3 libraries sorted by npm weekly downloads (GitHub stars shown too). The user chooses.
- Then: config + npm script, CI workflow (`workflow_dispatch`, Ubuntu only), HTML report uploaded as artifact, never
  fail on the score, no external dashboard.
- Measure locally: wall-clock time (cold, incremental if supported), mutation score, killed/survived/no-coverage per file.
- Out of scope: improving tests, score threshold.

## Codebase Context

- `packages/addons` is small: 877 lines of TypeScript in `src/`, 7 test files in `test/spec/`.
- Test runner: Jest 30.4 with `@swc/jest`, `jsdom` environment, native ESM
  (`packages/addons/package.json` script `test`: `cross-env NODE_OPTIONS=--experimental-vm-modules jest --runInBand`).
- `packages/addons/jest.config.js`: `extensionsToTreatAsEsm: ['.ts']`, `moduleNameMapper` stripping `.js` from relative
  imports, `setupFilesAfterEnv: config/jest-setup.js`, swc transform targeting `es2020`.
- Node version: `.nvmrc` = `24`.
- CI: `.github/workflows/build.yml` runs on `ubuntu-24.04`, uses the local composite action
  `./.github/actions/build-setup`, uploads the coverage report with `actions/upload-artifact@v7` named
  `coverage-${{github.sha}}`. Actions are referenced by tag (`actions/checkout@v7`), not pinned by SHA.
- `.gitignore` has no entry for a mutation tool output folder yet (`reports/`, `.stryker-tmp/`, `.mutator/`, `.mootant/`).

## Research Findings: candidate libraries

Data collected on 2026-11-30 (npm downloads API, last week; GitHub API for stars).

| # | Library | Weekly downloads | GitHub stars | Latest | First release | License |
|---|---|---|---|---|---|---|
| 1 | StrykerJS (`@stryker-mutator/core`) | 7,667,858 (jest-runner: 942,728) | 3,454 | 10.1.1 (2026-10-23) | 2016 | Apache-2.0 |
| 2 | mutator (`@mizchi/mutator`) | 45,131 | 202 | 0.5.5 (2026-11-24) | 2026-10-16 | MIT |
| 3 | mootant (`mootant`) | 775 | 8 | 0.3.0 (2026-11-30) | 2026-10-10 | MIT |

Discarded: `mutode` (50 downloads/week, last release 2018), `grunt-mutation-testing` (11, last push 2016),
`mutant-cafe` (Effect-TS only), `@systemfsoftware/stryker-js` (a fork of StrykerJS).

### 1. StrykerJS

Pros
- De facto standard for JS/TS, mature, very active (pushed 2026-11-28), large community and docs.
- Official Jest runner (`@stryker-mutator/jest-runner`) supporting Jest 30, CommonJS and native ESM.
- `--incremental` mode: reuses results of unchanged code and tests from `reports/stryker-incremental.json`.
- Reports: self-contained HTML (`reports/mutation/mutation.html`), JSON (mutation-testing-elements schema),
  clear-text, progress. Dashboard reporter is opt-in, so nothing is sent unless configured.
- Optional `@stryker-mutator/typescript-checker` drops mutants that do not compile.
- Same license as this repo (Apache-2.0).

Cons
- Copies the project into a sandbox (`.stryker-tmp/`) before each run: extra startup cost, and in a monorepo the
  workspace `node_modules` layout needs checking.
- ESM with Jest needs `--experimental-vm-modules` passed to the test runner process (`testRunnerNodeArgs`); `perTest`
  coverage analysis with ESM should be verified on this project (flagged as uncertain).
- Heaviest dependency footprint of the three.

### 2. mutator (`@mizchi/mutator`)

Pros
- Built for fast reruns: in-memory instrumentation (no sandbox), per-function result cache, `--since <ref>` diff mode.
  Its own benchmark (Vitest projects) shows reruns 3 to 6 times faster than StrykerJS, first runs up to 1.7 times slower.
- Emits the same mutation-testing-elements JSON/HTML format as StrykerJS, plus GitHub annotations.
- Extra analyses: kill matrix, "may be unnecessary" code report, agent reporter.

Cons
- **Jest support is experimental** ("Jest 30 in native ESM mode"); designed first for Vitest. Untested with `@swc/jest`
  and `jsdom` on our side.
- 0.x, 6 weeks old, essentially one maintainer: API and config may change between minor versions.
- Requires Node 24+ (fine today with `.nvmrc` = 24, but it ties the tool to that floor).
- The HTML report loads its web component from unpkg: viewing the CI artifact needs network access.

### 3. mootant

Pros
- Supports Jest 29.7/30 as a peer dependency, Node `^20.19 || >=22.12`.
- Single-file offline HTML report (`.mootant/report.html`), suited for a CI artifact.
- Cached verdicts on reruns; ships an agent skill to find and fix weak tests.

Cons
- Very low adoption (775 downloads/week, 8 stars), 7 weeks old, single maintainer: highest abandonment risk.
- 0.x, no track record on Jest + swc + ESM + jsdom setups.
- Own report format (not the mutation-testing-elements standard, to be verified).

## Patterns to Follow

- Run the tool from the `packages/addons` workspace, exposed as `npm run test:mutation -w packages/addons` (name to
  confirm in the plan).
- Reuse `./.github/actions/build-setup` in the new workflow, `ubuntu-24.04`, `actions/upload-artifact@v7` with a
  `${{github.sha}}` suffix like the coverage artifact, upload even on failure.
- Add the tool output folders to `.gitignore`.
- Config file in JS with the Apache license header (`eslint-plugin-notice` enforces it on `*.js`).
- Load Node with `nvm use` (memory: node-version-from-nvmrc).

## Dependencies

- New devDependencies in `packages/addons` only.
- Local measurement must be repeated in CI (GitHub runners have 4 vCPU on public repos), since the frequency and OS
  matrix decision depends on the CI time, not the local one.
