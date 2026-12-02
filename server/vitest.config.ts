import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://librarium:librarium@localhost:5432/librarium_test',
      APP_PASSWORD: 'test-password',
      APP_SECRET: 'test-secret-test-secret-test-secret-0123456789',
      DATA_DIR: './.test-data',
    },
  },
});
