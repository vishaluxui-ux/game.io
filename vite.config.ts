import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The old prototype keeps its own tests in its own folder.
  test: { include: ['test/**/*.test.ts'] },
});
