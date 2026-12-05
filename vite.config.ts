import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/Anatolian_uncanny_atlas/' : '/',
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
}));
