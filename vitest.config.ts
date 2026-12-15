import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts', 'server.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'html'],
      reportsDirectory: './coverage',
      include: [
        'shared/**/*.ts',
        'src/**/*.{ts,tsx}',
        'api/*.ts',
        'api/_lib/**/*.ts',
        'server.ts',
      ],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/test/**',
        'src/types/**',
        'api/_lib/httpTypes.ts',
      ],
      thresholds: {
        lines: 75,
        statements: 75,
        branches: 65,
        functions: 75,
      },
    },
  },
});
