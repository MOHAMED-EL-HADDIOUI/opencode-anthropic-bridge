/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  transform: {},
  extensionsToTreatAsEsm: ['.mjs'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.mjs$': '$1.mjs',
  },
  testMatch: ['**/tests/**/*.test.mjs'],
  collectCoverageFrom: [
    '*.mjs',
    '!jest.config.mjs',
    '!cli.mjs',
  ],
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 50,
      statements: 50,
    },
  },
  testTimeout: 30000,
  verbose: true,
};
