import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_API_BASE_URL || 'http://localhost:8081';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/books': {
          target,
          changeOrigin: true,
        },
        '/students': {
          target,
          changeOrigin: true,
        },
        '/admin': {
          target,
          changeOrigin: true,
        },
        '/transactions': {
          target,
          changeOrigin: true,
        },
        '/borrow-requests': {
          target,
          changeOrigin: true,
        },
      },
    },
  };
});
