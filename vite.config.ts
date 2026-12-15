/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // 하위 경로(GitHub Pages의 /저장소이름/)에 올려도 파일을 찾도록 상대 경로로 빌드한다.
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5230 },
  preview: { port: 5230 },
  // three.js 묶음은 3D 화면에서만 따로 불러오므로 크기 경고 기준을 올린다.
  build: { chunkSizeWarningLimit: 800 },
  test: { environment: 'node' },
});
