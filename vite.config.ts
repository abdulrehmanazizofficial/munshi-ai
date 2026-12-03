import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { munshiApiPlugin } from './server/munshiApiPlugin';

export default defineConfig({
  plugins: [react(), munshiApiPlugin()],
  server: {
    port: 5173,
    host: true
  }
});
