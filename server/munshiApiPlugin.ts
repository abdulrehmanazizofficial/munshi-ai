import type { Plugin } from 'vite';
import { attachMunshiMiddleware, handleMunshiApiRequest } from './munshiApiHandler';

export { handleMunshiApiRequest };

export function munshiApiPlugin(): Plugin {
  return {
    name: 'munshi-api-middleware',
    async configureServer(server) {
      let env: Record<string, string> = process.env as Record<string, string>;
      try {
        const vite = await import('vite');
        if (vite.loadEnv) {
          env = { ...env, ...vite.loadEnv(server.config.mode, server.config.root, '') };
        }
      } catch {
        // use process.env
      }
      if (env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = env.GOOGLE_APPLICATION_CREDENTIALS;
      }
      if (env.FIREBASE_SERVICE_ACCOUNT && !process.env.FIREBASE_SERVICE_ACCOUNT) {
        process.env.FIREBASE_SERVICE_ACCOUNT = env.FIREBASE_SERVICE_ACCOUNT;
      }
      attachMunshiMiddleware(server.middlewares, env.GEMINI_API_KEY);
    },
    async configurePreviewServer(server) {
      let env: Record<string, string> = process.env as Record<string, string>;
      try {
        const vite = await import('vite');
        if (vite.loadEnv) {
          env = { ...env, ...vite.loadEnv(server.config.mode, server.config.root, '') };
        }
      } catch {
        // use process.env
      }
      if (env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = env.GOOGLE_APPLICATION_CREDENTIALS;
      }
      if (env.FIREBASE_SERVICE_ACCOUNT && !process.env.FIREBASE_SERVICE_ACCOUNT) {
        process.env.FIREBASE_SERVICE_ACCOUNT = env.FIREBASE_SERVICE_ACCOUNT;
      }
      attachMunshiMiddleware(server.middlewares, env.GEMINI_API_KEY);
    }
  };
}
