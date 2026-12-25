import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const vazio = fileURLToPath(new URL('./src/core/io/vazio.ts', import.meta.url));

// Caminhos relativos: o mesmo build abre no app nativo, no GitHub Pages e como página do Claude.
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { alias: { html2canvas: vazio, canvg: vazio, dompurify: vazio } },
  build: { target: ['es2022', 'safari15'], assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
