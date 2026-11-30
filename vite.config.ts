import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import {validateBuild} from './server/education/release.mjs';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    validateBuild(env);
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
      plugins: [react(), {
        name:'education-staging-entry',
        transformIndexHtml:{order:'pre',handler(html){
          if(env.VITE_EDUCATION_TARGET!=='staging')return html;
          // Only the education module mounts on the isolated preview. The legacy
          // shell would attempt anonymous initialization and writes to other modules.
          return html.replace(/<title>[^<]*<\/title>/,'<title>Nghiệm thu Nội dung giáo dục · EBUS</title>').replace('/index.tsx','/components/education/staging.tsx')
            .replace(/<script\b(?![^>]*type="module")[^>]*>[\s\S]*?<\/script>/g,'');
        }}
      }],
      define: {
        'process.env.API_KEY': JSON.stringify(env.VITE_EDUCATION_TARGET==='staging'?'':env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.VITE_EDUCATION_TARGET==='staging'?'':env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
