/*
 * vite.config.js — Vite build tool and dev server configuration
 * The proxy setting forwards any /api/* requests from the frontend dev server
 * to the backend running on port 5000. This means frontend code can call
 * /api/health instead of http://localhost:5000/api/health, and avoids CORS
 * issues during development.
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
