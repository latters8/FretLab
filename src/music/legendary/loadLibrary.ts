/**
 * Загрузка библиотеки соло во время работы приложения.
 *
 * Файл библиотеки публикуется под постоянным именем (`legendaryLibrary.json`),
 * а не отдельным чанком сборки. Имя чанка меняется при каждом выпуске, и
 * открытая вкладка после деплоя получает 404 — соло перестаёт грузиться.
 * Постоянное имя переживает обновление: файл остаётся на месте, а кеш
 * проверяется заново.
 */

import { unpackLibrary, type LegendaryLibrary, type PackedLibrary } from './library.ts';

/** Адрес файла библиотеки относительно базы приложения. */
export const LEGENDARY_LIBRARY_URL = `${import.meta.env.BASE_URL}legendaryLibrary.json`;

let pending: Promise<LegendaryLibrary> | null = null;

/**
 * Загрузить библиотеку соло.
 *
 * Повторные вызовы возвращают тот же результат: файл большой, а нужен он
 * и разделу соло, и генератору импровизации. Неудачная попытка не
 * запоминается — её можно повторить.
 */
export function loadLegendaryLibrary(): Promise<LegendaryLibrary> {
  if (!pending) {
    pending = fetch(LEGENDARY_LIBRARY_URL, { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<PackedLibrary>;
      })
      .then((packed) => unpackLibrary(packed))
      .catch((error: unknown) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}
