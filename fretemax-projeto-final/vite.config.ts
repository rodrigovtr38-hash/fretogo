// =========================================================
// NOME DO ARQUIVO: vite.config.ts
// CTO-Log: Otimização de Compilação Final e Blindagem de PWA (WebAPK).
// =========================================================

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { MANIFESTO } from './src/pwa/manifesto';

export default defineConfig({
  plugins: [
    react({
      jsxRuntime: 'automatic',
    }),
    tailwindcss(),
    
    // PWA-1: um manifesto (src/pwa/manifesto.ts), um service worker
    // (src/pwa/sw.js → /sw.js) e um registro (src/pwa/registro.ts).
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/pwa',
      filename: 'sw.js',
      registerType: 'prompt',
      injectRegister: false,
      manifest: MANIFESTO as any,
      manifestFilename: 'manifest.webmanifest',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'sons/*.wav'],
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,wav}'],
        // COM-7: a imagem de compartilhamento é só para redes sociais; não vai para o app instalado.
        globIgnores: ['og-fretogo.png'],
        maximumFileSizeToCacheInBytes: 4000000,
      },
      devOptions: { enabled: false },
    })
  ],

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },

  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version),
  },

  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    open: false,
  },

  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
  },

  optimizeDeps: {
    include: [
      'react', 'react-dom', 'react-router-dom', 'firebase/app',
      'firebase/auth', 'firebase/firestore', 'firebase/storage',
      '@react-google-maps/api', 'geofire-common',
    ],
    esbuildOptions: { target: 'es2020' },
  },

  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild',
    cssMinify: true,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: 4096,
    modulePreload: { polyfill: true },
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage'],
          maps: ['@react-google-maps/api', 'geofire-common'],
          ui: ['lucide-react', 'motion', 'clsx', 'tailwind-merge'],
        },
        chunkFileNames: 'assets/chunks/[name]-[hash].js',
        entryFileNames: 'assets/entry/[name]-[hash].js',
        assetFileNames: 'assets/static/[name]-[hash].[ext]',
      },
    },
  },

  esbuild: {
    drop: process.env.NODE_ENV === 'production' ? ['debugger'] : [],
  },
});
