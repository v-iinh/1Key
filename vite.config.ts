import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Firebase Hosting serves this folder (see firebase.json).
    outDir: 'dist',
    sourcemap: false,
  },
});
