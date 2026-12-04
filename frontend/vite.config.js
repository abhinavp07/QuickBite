import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Read the repository-root .env (shared with the backend and Docker
  // Compose). Only VITE_* variables are exposed to browser code.
  envDir: '..',
  server: { port: 5173, strictPort: true }, // must match the backend's CORS_ORIGIN
});
