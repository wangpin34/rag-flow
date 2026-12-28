import react from '@vitejs/plugin-react';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import { resolve } from 'path';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/types'),
        '@generated': resolve('src/generated'),
        '@repository': resolve('src/main/repository')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/types'),
        '@generated': resolve('src/generated'),
        '@repository': resolve('src/main/repository')
      }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/types'),
        '@generated': resolve('src/generated')
      }
    },
    plugins: [react()]
  }
});
