/**
 * Jest config for the Guild isolation suite, which runs against a real PostgreSQL. Kept apart from
 * the unit config in package.json so `pnpm test` never needs a database: the suite's files end in
 * `.int-spec.ts`, which the unit run's `.spec.ts` pattern does not match.
 */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.int-spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/__integration__/global-setup.ts',
  // Suites share one database, so they take turns.
  maxWorkers: 1,
  testTimeout: 30000,
  // Something in the Nest + Prisma pool teardown keeps the event loop alive after the last test;
  // the suite has nothing left to flush, so exit instead of hanging CI.
  forceExit: true,
};
