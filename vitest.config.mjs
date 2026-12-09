import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // `server-only` throws outside a React Server Components build; in tests it's a no-op.
    alias: { 'server-only': fileURLToPath(new URL('./tests/server-only.js', import.meta.url)) },
  },
  test: { environment: 'node', include: ['tests/**/*.test.js'] },
});
