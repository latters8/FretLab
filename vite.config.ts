import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Библиотека соло весит почти мегабайт, поэтому в чанк сборки она не
 * попадает: файл публикуется под постоянным именем и грузится во время
 * работы приложения.
 *
 * Постоянное имя — главное: имя чанка меняется при каждом выпуске, и
 * открытая вкладка после деплоя получает 404, а соло перестаёт грузиться.
 */
const LEGENDARY_LIBRARY_FILE = 'legendaryLibrary.json';

function legendaryLibraryAsset(): Plugin {
  let file = '';

  return {
    name: 'fretlab-legendary-library',

    configResolved(config) {
      file = resolve(config.root, 'src/data', LEGENDARY_LIBRARY_FILE);
    },

    // На dev-сервере файл отдаётся тем же путём, что и на проде.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (!path.endsWith(`/${LEGENDARY_LIBRARY_FILE}`)) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(readFileSync(file));
      });
    },

    // В сборке файл кладётся в корень дистрибутива без хеша в имени.
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: LEGENDARY_LIBRARY_FILE,
        source: readFileSync(file, 'utf8'),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), legendaryLibraryAsset()],
  
  // ✅ Базовый путь для GitHub Pages
  base: '/FretLab/',
  
  // 🖥️ Настройки сервера для разработки
  server: {
    port: 3000,
    host: true,
    strictPort: true,
    open: true,
  },
  
  // 📦 Настройки сборки
  build: {
    outDir: 'dist',
    sourcemap: true,
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000, // Скрывает желтые предупреждения до 1 МБ
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          // 1. Изолируем ядро React в отдельный файл
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          
          // 2. Изолируем тяжелые библиотеки для работы со звуком и MIDI
          if (
            id.includes('node_modules/tone/') || 
            id.includes('node_modules/midi-writer-js/')
          ) {
            return 'vendor-audio';
          }
          
          // Для всех остальных библиотек (например, openai или react-helmet-async) 
          // возвращаем undefined — Rollup разобьёт их на оптимальные чанки сам.
        },
      },
    },
  },
});
