# Implementation: set up mutation testing with StrykerJS

- **Written with**: Claude Code (Claude Opus 5.5)

## Completed

- `packages/addons/package.json`: devDependencies `@stryker-mutator/core` and `@stryker-mutator/jest-runner` `~10.1.1`,
  script `test-mutation` (`stryker run`).
- `packages/addons/stryker.config.mjs`: Jest runner on the existing `jest.config.js`, `--experimental-vm-modules`,
  `perTest` coverage, `mutate: src/**/*.ts`, reporters html, json, clear-text, progress, `concurrency: '50%'`. No
  threshold, no dashboard.
- `.gitignore`, `eslint.config.mjs`: ignore `.stryker-tmp/` and `reports/`.
- `.github/workflows/mutation-testing.yml`: `workflow_dispatch` on `ubuntu-24.04`, HTML/JSON report uploaded as
  `mutation-report-<sha>`. Temporary `push` trigger on this branch, to remove before the merge.
- `CLAUDE.md`: mutation testing command.

## Deviations from Plan

- Script named `test-mutation` instead of `test:mutation`, to match `test-check` in the same `package.json`.
- `concurrency: '50%'` added. With the default (logical cores - 1 = 11 processes on a 6-core/12-thread i7-10750H), the
  CPU is overloaded and many mutants time out. A timeout counts as detected, so results were wrong and unstable:
  two identical cold runs gave 66 then 92 timeouts, and mutants that survived in one run timed out in the other
  (`src/paths.ts:20-21`). At 4 or 6 processes, results are stable. On a 4-vCPU GitHub runner the default would be 4
  processes (Stryker uses n when n <= 4), with the same risk; 50% gives 2.
- `ignoreStatic` not enabled. Stryker warns that 53 static mutants take 87% of the time, but `--ignoreStatic` only
  ignored 15 mutants and the run took the same time (194 s vs 197 s). The cost is the per-mutant overhead of Jest with
  jsdom and ESM (dry run: 1.5 s of tests, 4 s of overhead).

## Local Measurements

Machine: Intel i7-10750H (6 cores, 12 threads), Node 24.22.3, 199 mutants in 9 files, 128 tests.

| Run | Concurrency | Wall clock | Score | Killed | Timeout | Survived | No cov | Errors |
|---|---|---|---|---|---|---|---|---|
| cold, default | 11 | 184 s | 97.47 (wrong) | 127 | 66 | 5 | 0 | 1 |
| cold, default, `--incremental` | 11 | 195 s | 98.98 (wrong) | 103 | 92 | 2 | 0 | 2 |
| rerun, no change, `--incremental` | 11 | 8.6 s | same as above | | | | | |
| cold | 4 | 268 s | 95.92 | 183 | 5 | 8 | 0 | 3 |
| cold, `50%` run 1 | 6 | 227 s | 95.92 | 181 | 7 | 8 | 0 | 3 |
| cold, `50%` run 2 | 6 | 197 s | 95.92 | 182 | 6 | 8 | 0 | 3 |
| cold, `50%`, `--ignoreStatic` | 6 | 194 s | 96.13 | 171 | 3 | 7 | 0 | 3 |

Per file (cold, `50%`, run 2):

| File | Score | Killed | Timeout | Survived | No cov | Errors |
|---|---|---|---|---|---|---|
| plugins/css-classes.ts | 100.00 | 11 | 0 | 0 | 0 | 0 |
| plugins/elements.ts | 100.00 | 7 | 0 | 0 | 0 | 0 |
| plugins/overlays.ts | 100.00 | 21 | 2 | 0 | 0 | 0 |
| plugins/style.ts | 100.00 | 19 | 2 | 0 | 0 | 0 |
| bpmn-elements.ts | 100.00 | 36 | 0 | 0 | 0 | 0 |
| paths.ts | 91.67 | 22 | 0 | 2 | 0 | 0 |
| plugins-support.ts | 91.89 | 66 | 2 | 6 | 0 | 3 |

## CI Measurements

First run on `ubuntu-24.04` (4 vCPU, so 2 test runner processes with `concurrency: '50%'`), commit `115822f`:

- Job: 6 min 33 s. Build setup (`npm ci` with cache): 15 s. Mutation testing step: 6 min 12 s. Artifact upload: 1 s
  (report of 168 KB).
- Score 96.43: killed 186, timeout 3, survived 7, no coverage 0, errors 3. Close to the local runs (95.92, 8
  survivors): the difference is 1 mutant of `plugins-support.ts`, the file where killed and timeout move between runs.

| File | Score | Killed | Timeout | Survived | No cov | Errors |
|---|---|---|---|---|---|---|
| plugins/css-classes.ts | 100.00 | 11 | 0 | 0 | 0 | 0 |
| plugins/elements.ts | 100.00 | 7 | 0 | 0 | 0 | 0 |
| plugins/overlays.ts | 100.00 | 23 | 0 | 0 | 0 | 0 |
| plugins/style.ts | 100.00 | 21 | 0 | 0 | 0 | 0 |
| bpmn-elements.ts | 100.00 | 36 | 0 | 0 | 0 | 0 |
| paths.ts | 91.67 | 22 | 0 | 2 | 0 | 0 |
| plugins-support.ts | 93.24 | 66 | 3 | 5 | 0 | 3 |

## Test Results

- Lint: pass (`npm run lint-check`, after `npm run build -w packages/addons`: the 4 `import/no-unresolved` errors
  without a build are unrelated, CI builds first).
- Tests: 128 passed (`npm test -w packages/addons`).

## Follow-up Tasks

- Remove the temporary `push` trigger from `.github/workflows/mutation-testing.yml` before the merge.
- Decide frequency and OS matrix from the CI timing.
- Out of scope here: kill the 8 survivors, add a threshold.
- Separate task: migrating to Vitest would likely cut the duration. The Stryker Jest runner has no hot reload (the
  issue stryker-mutator/stryker-js#3455 was closed by the stale bot in 2023), so each mutant pays the Jest setup
  (jsdom + ESM), while the Vitest runner drives a long-lived Vitest instance. Not measured on this repository.
