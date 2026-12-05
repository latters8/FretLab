/**
 * Поведение окна табулатуры в генераторе соло.
 *
 * Табулатура длинная — в окно помещается только её начало. Окно едет не за
 * каждой нотой, а по тактам: как только указатель входит в новый такт, окно
 * показывает его целиком. Подсветка показывает текущую ноту, а весь такт виден
 * заранее — его можно прочитать до того, как он зазвучит.
 *
 * Логика вынесена в отдельный модуль, чтобы её можно было проверить без
 * браузера.
 */

/** Отступ от левого края окна до начала такта, пиксели. */
export const TAB_BAR_MARGIN = 16;

/** Нота с началом по долям — всё, что нужно, чтобы найти границы тактов. */
export interface TabBarNote {
  /** Начало ноты в долях от начала партии. */
  beatStart: number;
}

/** Границы такта в табулатуре. */
export interface TabBar {
  /** Номер такта, начиная с нуля. */
  index: number;
  /** Индекс первой ноты такта в списке нот. */
  startIndex: number;
  /** X-координата начала такта. */
  startX: number;
  /** X-координата конца такта. */
  endX: number;
}

/**
 * Границы тактов в табулатуре.
 *
 * Такты идут подряд, без пауз, поэтому номер такта ноты считается как
 * `floor(beatStart / beatsPerBar)`. Пустые такты (без нот) в список не
 * попадают: показывать нечего.
 *
 * @param notes       Ноты партии в порядке игры
 * @param beatsPerBar Долей в такте
 * @param noteSpacing Шаг табулатуры, пиксели
 * @param startX      X-координата первой ноты
 */
export function tabBarBounds(
  notes: TabBarNote[],
  beatsPerBar: number,
  noteSpacing: number,
  startX: number,
): TabBar[] {
  if (notes.length === 0 || beatsPerBar <= 0) return [];

  const bars: TabBar[] = [];
  let currentBar = -1;

  for (let index = 0; index < notes.length; index++) {
    const bar = Math.floor(notes[index].beatStart / beatsPerBar);
    if (bar === currentBar) continue;
    currentBar = bar;
    const x = startX + index * noteSpacing;
    bars.push({ index: bar, startIndex: index, startX: x, endX: x });
  }

  // Конец такта — это начало следующего, а у последнего такта — конец партии.
  for (let i = 0; i < bars.length - 1; i++) bars[i].endX = bars[i + 1].startX;
  const last = bars[bars.length - 1];
  if (last) last.endX = startX + notes.length * noteSpacing;

  return bars;
}

/**
 * Куда прокрутить окно, чтобы такт был виден целиком.
 *
 * Такт встаёт к левому краю окна: он читается целиком, а следующий такт
 * заходит справа — его видно заранее.
 *
 * @param bar         Границы такта
 * @param clientWidth Ширина видимой части окна
 * @param maxScroll   Максимальное смещение окна
 * @returns Новое смещение окна
 */
export function tabBarScrollTarget(
  bar: TabBar,
  clientWidth: number,
  maxScroll: number,
): number {
  // Окно без ширины — значит, таб ещё не показан. Прокручивать нечего.
  if (clientWidth <= 0) return 0;
  // Первый такт начинается в начале партии: сдвигать окно некуда, иначе из-под
  // левого края уедут подписи струн.
  if (bar.startIndex === 0) return 0;
  const target = bar.startX - TAB_BAR_MARGIN;
  return Math.max(0, Math.min(maxScroll, target));
}
