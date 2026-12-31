import { defineConfig } from 'vitest/config';

// Tests arrive with the API in phase B1 (integration tests use a real PostgreSQL test database).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
});
