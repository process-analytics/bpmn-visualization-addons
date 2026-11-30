# Implementation Plan: set up mutation testing with StrykerJS

- **Written with**: Claude Code (Claude Opus 5.5)

## Overview

Add StrykerJS to `packages/addons`, run with the official Jest runner on the existing Jest config, expose it as an npm
script, and add a GitHub workflow triggered manually that uploads the HTML report. The score never fails anything.

Decisions taken with the user:
- Library: StrykerJS.
- CI: `workflow_dispatch` on `ubuntu-24.04` only. Since `workflow_dispatch` only works once the file is on `main`, a
  temporary `push` trigger limited to this branch is added to get a first CI timing, then removed before the merge.

## Dependencies

- Order: dependencies, config, script, ignores, local runs, workflow, CI run, removal of the temporary trigger.

## File Changes

### `packages/addons/package.json`
- Add devDependencies `@stryker-mutator/core` and `@stryker-mutator/jest-runner`, `~10.1.1`, following the `~` range
  convention of the file. Install with `npm install -w packages/addons` so `package-lock.json` is updated.
- Add the script `test:mutation` running `stryker run`. Incremental mode stays a CLI flag
  (`npm run test:mutation -w packages/addons -- --incremental`) so CI always runs a full analysis.
- Consider: `@stryker-mutator/typescript-checker` is not added, to keep the setup minimal. Mutants that do not compile
  are still caught as runtime errors or killed by tests. Can be added later if the timing shows wasted runs.

### `packages/addons/stryker.config.mjs` (new)
- Apache license header (required by `eslint-plugin-notice`), JSDoc type
  `@type {import('@stryker-mutator/api/core').PartialStrykerOptions}` like `jest.config.js` does for Jest.
- `testRunner: 'jest'`, `jest.configFile: 'jest.config.js'`.
- `testRunnerNodeArgs: ['--experimental-vm-modules']`, the Stryker equivalent of the `NODE_OPTIONS` of the `test` script,
  required for Jest native ESM.
- `mutate: ['src/**/*.ts']`.
- `coverageAnalysis: 'perTest'` (fastest). Fallback to `'all'` if it does not work with Jest ESM, and record why.
- Reporters: `html`, `json`, `clear-text`, `progress`. No `dashboard`.
- `thresholds.break` left `null` (default) so the score never fails the run.
- `incrementalFile` left at the default `reports/stryker-incremental.json`.
- Consider: if the sandbox breaks module resolution in the workspace (hoisted `node_modules` at the root), check the
  Stryker symlink behavior before changing anything else.

### `.gitignore`
- Add `.stryker-tmp/` and `packages/addons/reports/` in a section named for StrykerJS.

### `eslint.config.mjs`
- Add `'**/.stryker-tmp/*'` and `'**/reports/*'` to `ignores`, so a leftover sandbox or report is not linted.

### `.github/workflows/mutation-testing.yml` (new)
- Name `Mutation Testing`, trigger `workflow_dispatch`, plus the **temporary** `push` trigger on branch
  `add-mutation-testing`.
- One job on `ubuntu-24.04`: `actions/checkout@v7`, `./.github/actions/build-setup`, then
  `npm run test:mutation -w packages/addons` (follow `build.yml`).
- Upload `packages/addons/reports/mutation` with `actions/upload-artifact@v7`, name `mutation-report-${{github.sha}}`,
  run when the mutation step ran even if it failed (same condition as the coverage upload in `build.yml`).
- No `thresholds`, no secrets, no dashboard.

### `CLAUDE.md`
- In "Testing", add the mutation testing command, its incremental variant, and where the report is written.

## Testing Strategy

No test code change (out of scope). Verification:
- Existing tests still pass: `npm test -w packages/addons`.
- Lint passes: `npm run lint-check` (new config file has the header).
- Local measurement, Node from `.nvmrc`, on a 12-core machine:
  1. cold full run, wall-clock time with `time`;
  2. incremental run right after, no change (`--incremental` twice: first to create the file, second measured);
  3. record mutation score and killed / survived / no coverage / timeout / errors per file from the clear-text output
     or `reports/mutation/mutation.json`.
- CI measurement: push, read the job duration and the step duration of the mutation run, check the artifact is there.
- Then remove the `push` trigger in a separate commit.

## Documentation

- `CLAUDE.md` only. No README change (the README has no test command section).

## Rollout Considerations

- Results and timings written to `implementation.md`, with a recommendation on frequency (manual, nightly, weekly,
  every PR) and OS matrix. The user decides.
- Commits: dependencies + config + script + ignores; workflow; removal of the temporary trigger. Task files are
  committed with the branch and removed by the last commit, after the review.
