import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    if (env.VITE_EDUCATION_STAFF_AUTH === 'true') {
      const project = env.VITE_FIREBASE_PROJECT_ID || '';
      const buckets = [project + '.appspot.com', project + '.firebasestorage.app'];
      if (env.VERCEL_ENV === 'production' || !/^(?:demo-[a-z0-9-]+|[a-z0-9-]+-staging)$/.test(project) ||
        env.VITE_FIREBASE_AUTH_DOMAIN !== project + '.firebaseapp.com' ||
        !buckets.includes(env.VITE_FIREBASE_STORAGE_BUCKET) || !env.VITE_FIREBASE_API_KEY) {
        throw Error('Cấu hình Firebase staging phải tách biệt trước khi bật xác thực nhân viên.');
      }
    }
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: env.VITE_EDUCATION_V2 === 'true' ? {
          '/api/education': {
            target: 'http://127.0.0.1:' + (env.EDU_PORT || '4317'),
            changeOrigin: false
          }
        } : undefined,
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
