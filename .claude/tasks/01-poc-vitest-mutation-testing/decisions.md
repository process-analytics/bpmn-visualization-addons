# Decisions taken without the user

- **Written with**: Claude Code (Claude Opus 5.5)
- **Context**: POC migrating the `packages/addons` tests from Jest to Vitest, then measuring StrykerJS. The user asked
  not to be solicited.

## 1. Start from `main` or from the StrykerJS branch?

- Options: `main` (clean Jest to Vitest migration, Stryker added later), `add-mutation-testing` (PR #572).
- Choice: `add-mutation-testing`, in the new branch `poc/vitest-mutation-testing`.
- Why: the goal is the Stryker duration. That branch already has the Stryker config, the npm script, the ignores and
  the CI workflow, so only the test runner changes, and the measurements compare with the Jest baseline on the same
  code and the same mutants. Rebasing on `main` once #572 is merged is trivial, since it only adds commits on top.
- Undo: rebase the migration commits onto `main` and add the Vitest runner on top of the Stryker setup after #572.

## 2. Vitest version

- Options: Vitest 5.1.2 (latest), Vitest 4.1.12 (the mizchi/mutator benchmark reports that StrykerJS 10 did not work
  with Vitest 5).
- Choice: Vitest 5.1.2.
- Why: the Vitest 5 issues of `@stryker-mutator/vitest-runner` (nested `describe` names, per-test coverage) were fixed
  before 10.1.1 (stryker-js#6260, #6247, #6262 closed 2026-10-19/20, 10.1.1 released 2026-10-23). Checked by comparing
  the survivors with the Jest run: a broken per-test filter makes every covered mutant survive.
- Undo: install `vitest@~4.1.12`.

## 3. Upgrade `@types/node` from 20 to 24

- Options: keep `~20.19.1` and force the install (`--legacy-peer-deps`), upgrade to 22, upgrade to 24.
- Choice: `~24.19.4`.
- Why: Vitest 5 has a peer dependency `@types/node: ^22.0.0 || >=24.0.0`, and npm refuses the install with 20. Node 24
  is the version pinned in `.nvmrc`, so the types now match the runtime. Forcing the install would hide the conflict for
  every later `npm install`.
- Undo: put back `~20.19.1` and use Vitest 4.

## 4. Replace `eslint-plugin-jest` with `@vitest/eslint-plugin`, pinned to `1.6.27`

- Options: keep `eslint-plugin-jest` (its config reads the version from `node_modules/jest/package.json`, so it breaks
  once Jest is removed), switch to `@vitest/eslint-plugin`.
- Choice: `@vitest/eslint-plugin`, exact version `1.6.27`, instead of the usual `~` range.
- Why: 1.6.28 raised its TypeScript peer dependency to `>=6.0.0` and the repository is on TypeScript 5.9, so `~1.6.27`
  resolves to 1.6.28 and fails to install. Pinning keeps the install working until TypeScript is upgraded.
- The `flat/style` config of eslint-plugin-jest has no equivalent preset: its rules (`prefer-to-be`,
  `prefer-to-contain`, `prefer-to-have-length`) are enabled one by one, plus the 3 rules the repository already set.
- Undo: switch to `~1.6.28` with TypeScript 6.

## 5. jsdom 26 instead of the latest 31

- Options: jsdom 31.0.1 (latest) and fix the tests, jsdom 26.1.0 (the version `jest-environment-jsdom` 30 shipped).
- Choice: `jsdom@~26.1.0`.
- Why: with jsdom 31, 4 tests of `test/spec/plugins/overlays.test.ts` fail: `toHaveStyle('display: inherit')` reads
  `inline`, a change of the computed style in jsdom, not a Vitest one. Keeping the same jsdom isolates the test runner
  change, so the Stryker measurements compare only Jest with Vitest. Upgrading jsdom is a separate change.
- Undo: `npm install -D -w packages/addons jsdom@~31.0.1` and adapt the 4 assertions.

## 6. Keep `concurrency: '50%'` with Vitest

- Options: keep 50%, go back to the Stryker default (logical cores - 1) now that Vitest is lighter.
- Choice: keep 50%.
- Why: at 11 processes on the 6-core/12-thread machine, two cold runs gave 17 and 18 timeouts and 6 survivors instead
  of 8, so 2 mutants were wrongly counted as detected, for only 10% less time (90 s vs 100 s).
- Undo: remove `concurrency` from `packages/addons/stryker.config.mjs`.

## 7. Push the POC branch and run the mutation workflow on it

- Options: local measurements only, push the branch with a temporary `push` trigger to get the CI duration.
- Choice: push `poc/vitest-mutation-testing` with a temporary `push` trigger, as done for #572. No pull request opened.
- Why: the decision on frequency and OS matrix depends on the CI duration, not the local one, and the CI run also
  checks that `npm ci` gives a working Vitest install from the lockfile (locally, npm twice nested `vitest` and `jsdom`
  under `packages/addons/node_modules`, where `@testing-library/jest-dom` and Vitest could not find them).
- Undo: delete the remote branch (`git push origin --delete poc/vitest-mutation-testing`) and revert the trigger commit.

## 8. Remove the temporary trigger right after the CI measurement

- Options: keep it on the POC branch, remove it now.
- Choice: remove it in a dedicated commit once the CI run was read.
- Why: every later push would re-run the mutation workflow for nothing, and the branch stays ready to become a pull
  request.
- Undo: revert the commit `ci: stop running mutation testing on push to the vitest poc branch`.

## 9. No pull request, no change of the CI frequency

- Options: open a draft pull request for the migration, fold the migration into #572, change the workflow to run on
  every pull request now that it takes 1.5 minutes.
- Choice: none of them. The branch is pushed, the results are written down, and the frequency stays the one chosen for
  #572 (manual + weekly).
- Why: the request was an experiment with measurements. Opening a pull request, changing the scope of #572 or the CI
  frequency are decisions about what lands, and they are cheap to take after the review.
- Undo: not applicable.
