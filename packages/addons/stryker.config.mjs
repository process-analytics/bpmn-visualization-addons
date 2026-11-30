/*
Copyright 2026 Bonitasoft S.A.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  // The default (logical cores - 1) overloads the CPU with jsdom test runners, so mutants time out and are wrongly reported as detected
  concurrency: '50%',
  coverageAnalysis: 'perTest',
  jest: {
    configFile: 'jest.config.js',
  },
  mutate: ['src/**/*.ts'],
  reporters: ['html', 'json', 'clear-text', 'progress'],
  testRunner: 'jest',
  // Jest runs the tests as native ES modules, like the 'test' npm script does with NODE_OPTIONS
  testRunnerNodeArgs: ['--experimental-vm-modules'],
};

export default config;
