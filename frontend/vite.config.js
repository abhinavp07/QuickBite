import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Use the root .env shared with the backend.
  envDir: '..',
  server: { port: 5173, strictPort: true }, // must match the backend's CORS_ORIGIN
});
