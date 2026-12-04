import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { munshiApiPlugin } from './server/munshiApiPlugin';

export default defineConfig({
  plugins: [react(), munshiApiPlugin()],
  server: {
    port: 5173,
    host: true
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('react') || id.includes('scheduler')) return 'react-vendor';
          if (id.includes('firebase')) return 'firebase-vendor';
          if (id.includes('@google/genai')) return 'ai-vendor';
          if (id.includes('lucide-react')) return 'icons-vendor';
        }
      }
    }
  }
});
