import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const serverApiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || '';

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        // Proxy local de desarrollo para evitar problemas de CORS y mantener limpia la llamada
        '/api/decisions': {
          target: 'https://generativelanguage.googleapis.com',
          changeOrigin: true,
          rewrite: () => '/v1beta/decisions',
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              if (serverApiKey && !proxyReq.getHeader('x-goog-api-key')) {
                proxyReq.setHeader('x-goog-api-key', serverApiKey);
              }
            });
          },
        },
      },
    },
  };
});
