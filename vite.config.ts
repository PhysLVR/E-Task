import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/E-Task/',
  plugins: [
    react(),
    VitePWA({
      base: '/E-Task/',
      scope: '/E-Task/',
      registerType: 'autoUpdate',
      includeAssets: [
        'icon-180.png',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable-512.png',
        'favicon-light.png',
        'favicon-dark.png',
      ],
      devOptions: {
        enabled: true,
        type: 'module',
      },
      workbox: {
        cacheId: 'etask-pwa-v1',
        cleanupOutdatedCaches: true,
        navigateFallback: '/E-Task/index.html',
        globPatterns: ['**/*.{js,css,html,png,woff2,svg}'],
      },
      manifest: {
        id: '/E-Task/',
        name: 'E-Task',
        short_name: 'E-Task',
        description: 'مدیریت کارهای روزانه، درخت مهارت و تمرکز بر پایه انرژی',
        start_url: '/E-Task/',
        scope: '/E-Task/',
        lang: 'fa',
        dir: 'rtl',
        display: 'standalone',
        background_color: '#f4f1e7',
        theme_color: '#b03a28',
        icons: [
          { src: '/E-Task/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/E-Task/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/E-Task/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
