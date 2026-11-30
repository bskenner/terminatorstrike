import { defineConfig } from 'vite';

// Configuração pensada para o Replit: escuta em 0.0.0.0, porta 5000,
// e aceita qualquer host (o Replit usa domínios dinâmicos de preview).
export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5000,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5000,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
  },
});
