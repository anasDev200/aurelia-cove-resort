import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/globalSetup.ts'],
    hookTimeout: 120_000,
    testTimeout: 60_000,
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      SESSION_SECRET: 'dev-test-secret-0123456789abcdef0123456789abcdef',
      BCRYPT_ROUNDS: '4',
      CLIENT_ORIGIN: 'http://localhost:5173',
    },
  },
});
