# POC: Vitest instead of Jest, measured with StrykerJS

- **Written with**: Claude Code (Claude Opus 5.5)
- **Branch**: `poc/vitest-mutation-testing`, based on `add-mutation-testing` (PR #572), see `decisions.md` #1.

## What changed

- Test runner: Jest 30 + `@swc/jest` + `jest-environment-jsdom` replaced by Vitest 5.1.2 + jsdom 26.1 +
  `@vitest/coverage-v8`. `cross-env` removed (only used for `NODE_OPTIONS` of Jest).
- `packages/addons/vitest.config.js` replaces `jest.config.js`: no transform and no `moduleNameMapper` needed, Vite
  handles TypeScript and the `.js` imports. Coverage keeps `html` + `text-summary` in `coverage/`, so `build.yml` is
  unchanged (`npm test -- --coverage`).
- `config/vitest-setup.js` imports `@testing-library/jest-dom/vitest`.
- Tests: imports from `vitest`, `jest.fn`/`jest.spyOn` to `vi.fn`/`vi.spyOn`, `jest.SpiedFunction` to `MockInstance`.
  No assertion changed.
- ESLint: `eslint-plugin-jest` replaced by `@vitest/eslint-plugin` (decision #4).
- Stryker: `@stryker-mutator/jest-runner` replaced by `@stryker-mutator/vitest-runner`, `testRunnerNodeArgs` and
  `coverageAnalysis` removed (the Vitest runner always uses `perTest`).

Effort: about 20 lines of test code changed, the rest is configuration. The only real difficulty was npm: twice, a
`npm install -w packages/addons` nested a package (`vitest`, then `jsdom`) under `packages/addons/node_modules`, where
the hoisted `@testing-library/jest-dom` and `vitest` could not import it. Uninstalling and reinstalling fixed the
layout; the CI `npm ci` checks the lockfile gives the right one.

## Checks

- `npm test -w packages/addons`: 128 passed, 2.5 s (Vitest reports 2.5 s; the Jest dry run in Stryker was 5 s).
- `npm test -w packages/addons -- --coverage`: 100% statements, branches, functions, lines.
- `npm run test-check -w packages/addons`, `npm run lint-check`, `npm test -w packages/check-ts-support`: pass.

## Stryker measurements, local

Same machine as the Jest baseline (i7-10750H, 6 cores, 12 threads, Node 24.22.3), same 199 mutants.

| Run | Runner | Concurrency | Wall clock | Score | Killed | Timeout | Survived | Errors |
|---|---|---|---|---|---|---|---|---|
| cold | Jest | 6 (50%) | 197 to 227 s | 95.92 | 182 | 6 | 8 | 3 |
| cold | **Vitest** | 6 (50%) | **100 s** | 95.98 | 188 | 3 | 8 | 0 |
| cold, 2 runs | Vitest | 11 (default) | 89 to 91 s | 96.98 (wrong) | 175 to 176 | 17 to 18 | 6 | 0 |
| incremental, no change | Jest | 11 | 8.6 s | | | | | |
| incremental, no change | **Vitest** | 6 (50%) | **12.3 s** | 95.98 | 188 | 3 | 8 | 0 |

- **Same verdicts**: the 199 mutants are identical and the 8 survivors are exactly the same ones as with Jest. That
  rules out the Vitest 5 per-test filter bugs Stryker had before 10.1.1 (they made every covered mutant survive). The
  differences: the 3 `RuntimeError` of Jest are `Killed` with Vitest, and 7 mutants move between killed and timeout.
- **Concurrency**: the 50% setting is still needed with Vitest (decision #6).
- **Incremental**: slightly slower with Vitest (12 s vs 9 s), the startup of Vite costs more than Jest, and it does not
  matter at this size.

## Stryker measurements, CI

`ubuntu-24.04`, 4 vCPU, 2 test runner processes (50%).

| Runner | Run | Job | `npm ci` | Mutation step | Score | Killed | Timeout | Survived | Errors |
|---|---|---|---|---|---|---|---|---|---|
| Jest | [46419653668](https://github.com/process-analytics/bpmn-visualization-addons/actions/runs/46419653668) | 6 min 33 s | 15 s | **6 min 12 s** | 96.43 | 186 | 3 | 7 | 3 |
| Vitest | [46425014128](https://github.com/process-analytics/bpmn-visualization-addons/actions/runs/46425014128) | 1 min 48 s | 14 s | **1 min 24 s** | 95.98 | 188 | 3 | 8 | 0 |

- 4.4 times faster in CI, more than locally (2 times): with only 2 processes, the per-mutant overhead of Jest weighs
  more. The Stryker dry run shows it: 3.4 s of overhead for 0.7 s of tests with Vitest in CI.
- Same score as the local Vitest runs, same 8 survivors.
- `npm ci` from the lockfile gives a working install, so the nesting met locally does not reach CI.

## Conclusion

- The migration is small (configuration plus about 20 lines of tests) and keeps every test and every verdict.
- Mutation testing drops from 6 minutes to 1.5 minutes in CI. At that cost, running it on every pull request that
  touches `packages/addons/src` or `test` becomes reasonable, on Ubuntu only. The frequency stays the user's call: the
  workflow keeps the `workflow_dispatch` + weekly `schedule` of #572.
- The regular test suite is also faster: 2.5 s with Vitest, the Jest dry run in Stryker was 5 s.
- To land it: merge #572 first, then rebase this branch on `main`, drop the temporary trigger commit (already reverted
  here) and open a pull request for the migration alone.
