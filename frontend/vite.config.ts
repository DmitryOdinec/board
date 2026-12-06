import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    proxy: { '/ws': { target: 'http://localhost:8080', ws: true, changeOrigin: true } },
  },
  build: {
    // кладём готовый UI прямо в ресурсы Spring: один процесс = сайт + WebSocket
    outDir: process.env.BOARD_STATIC_DIR || '../../../PROGRAMMINGJAVA/PROJECTBOARD20261125/src/main/resources/static',
    // java -- \PROGRAMMING\PROGRAMMINGJAVA\PROJECTBOARD20261125\src\main\resources\static
    // node -- \PROGRAMMING\PROGRAMMINGNODEJS\PROJECTBOARD20261125\whiteboard-frontend
    emptyOutDir: true,
  },
});
