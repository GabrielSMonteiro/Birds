import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage-unit',
      include: ['src/utils/**/*.ts', 'src/data/**/*.ts'],
      exclude: ['src/utils/podiumCard.ts'],
    },
  },
});
