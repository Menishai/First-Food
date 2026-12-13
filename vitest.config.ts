import { defineConfig } from 'vitest/config';

// Kept separate from vite.config.ts so tests do not load the PWA and Tailwind plugins.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
