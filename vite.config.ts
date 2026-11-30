import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;
          if (id.includes('/node_modules/three/')) return 'vendor-three';
          if (id.includes('/framer-motion/') || id.includes('/motion-dom/')) return 'vendor-motion';
          if (/\/node_modules\/(react|react-dom|scheduler)\//u.test(id)) return 'vendor-react';
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    clearMocks: true,
    maxWorkers: 2,
    testTimeout: 20_000,
  },
});
