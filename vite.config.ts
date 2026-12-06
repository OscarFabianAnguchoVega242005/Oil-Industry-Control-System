import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Lee API_TOKEN y API_PORT del .env (sin prefijo VITE_, así el token nunca se incluye en el bundle).
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = env.API_PORT || '3001';
  if (!env.API_TOKEN) {
    console.warn('[vite] API_TOKEN no está definido en .env: las peticiones a /api serán rechazadas (401).');
  }

  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${apiPort}`,
          // changeOrigin reescribe Host a 127.0.0.1:<API_PORT>, que es lo que valida el backend.
          changeOrigin: true,
          // El proxy inyecta el token: el navegador nunca lo ve.
          headers: env.API_TOKEN ? { 'X-API-Token': env.API_TOKEN } : {},
        },
      },
    },
  };
});
