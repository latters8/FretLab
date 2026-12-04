# AUDIT.md — аудит FretLab перед внедрением фингеринг-солвера

Дата аудита: 04.12.2026 · Ветка: `2ea8511` («Add Yandex Metrika and Gsus2 trigger»)

Документ описывает: (1) карту потока данных генерации, (2) реальные модели нот в
репозитории, (3) найденные «затыки» с рекомендацией, (4) состояние табулатурного
рендера, (5) тесты, которые затрагивает изменение. В конце — список изменённых
файлов.

---

## 0. Ключевое расхождение с ТЗ (прочитать первым)

ТЗ описывает репозиторий с `src/ai/types.ts`, `src/ai/AIPhraseBuilder.ts`,
`src/components/SoloGenerator.tsx` и типом `NoteEvent { pitch: number; ... }`.
**В этом репозитории такой структуры нет.** Реальная картина:

| Из ТЗ | Что в репозитории на самом деле |
|---|---|
| `src/ai/types.ts` → `NoteEvent` | `NoteEvent` — класс из `midi-writer-js` (`src/types/midi-writer.d.ts:18`), к генерации нот отношения не имеет. Реальные модели нот: `LickNote`, `SyncNote`, `MelodyBeatEvent` |
| `src/ai/AIPhraseBuilder.ts` | Отдельного файла нет. Генерация фраз живёт в `src/services/AIEngine.ts` (`generateSmartLick`, `getPhraseSuggestions`, `generateSynchronizedSolo`) и `src/music/generators.ts` (`generateMelodyEvents`) |
| `src/components/SoloGenerator.tsx` | `src/components/tools/SoloGenerator.tsx` |
| `NoteEvent.string: 1..6` (1 = высокая E) | В репозитории струна **0-индексирована**: `0 = высокая E`, `5 = низкая E`. Конвенция зашита в `TablatureDisplay` (`note.string * stringSpacing`), `browserMidi` (`stringOpen[note.string]`), `SoloGenerator.playScore` (`stringToFreq[note.string]`) |
| `NoteEvent.pitch: number` (MIDI) | У `MelodyBeatEvent.pitch` — **имя ноты** (`'C#'`); у `LickNote` высоты не было вообще, только `string` + `fret` |

Решения по этим расхождениям (обоснованы в разделе 3):

1. **Строка остаётся 0-индексированной.** Смена на 1..6 сломала бы рендер табулатуры,
   экспорт MIDI и воспроизведение. Это единственное место, где я сознательно
   разошёлся с буквой ТЗ.
2. **Тип ноты солвера назван `FingeringNote`** (`src/ai/fingering/types.ts`) — имя
   `NoteEvent` уже занято midi-writer-js. Поля `pitch`/`string`/`fret`/`position`
   соответствуют ТЗ.
3. **Модели данных расширены аддитивно**: в `LickNote` добавлены `pitch?: string`
   и `position?: number`, в `MelodyBeatEvent` — `position?: number`. Все новые поля
   опциональны, старый код продолжает работать без изменений.

---

## 1. Карта потока данных генерации

### 1.1. Основной путь — «AI Студия» (`SoloGenerator`)

```
UI: кнопка «СГЕНЕРИРОВОАТЬ»
  └─ SoloGenerator.handleGenerateClick            src/components/tools/SoloGenerator.tsx:807
      └─ generateProgression                      src/components/tools/SoloGenerator.tsx:259
          └─ executeGeneration                    src/components/tools/SoloGenerator.tsx:604
              ├─ generateSynchronizedSolo(..., includeMelody = false)
              │                                   src/services/AIEngine.ts:1204
              │   → возвращает только аккорды (soloData.notes пуст)
              ├─ generateArrangement                src/engines/ArrangementCoordinator.ts:6
              │   └─ generateMelodyEvents          src/music/generators.ts:583
              │       ├─ chooseGuitarPosition      src/music/generators.ts:341  (жадный выбор струны/лада)
              │       ├─ applyMelodyTechniques     src/music/generators.ts:417
              │       └─ applyFingeringToNotes     src/music/generators.ts:883 → src/ai/fingering/apply.ts
              └─ маппинг melody → SyncNote[]      src/components/tools/SoloGenerator.tsx:~690
                  └─ fingerNotes                  src/components/tools/SoloGenerator.tsx:596
                      └─ applyFingeringToLickNotes  src/services/AIEngine.ts:270
```

Далее ноты расходятся в трёх потребителей:

```
Рендер:  <TablatureDisplay notes={soloData.notes} />   src/components/tools/SoloGenerator.tsx:1766
          └─ TablatureDisplay                          src/components/fretboard/TablatureDisplay.tsx:17
              рисует ноту по note.string (строка) и note.fret (лад)

Звук:    playScore                                     src/components/tools/SoloGenerator.tsx:~832
          freq = stringToFreq[note.string] * 2^(note.fret/12)      src/components/tools/SoloGenerator.tsx:~897
          └─ Tone.Part → audioManager → src/services/AudioManager.ts, src/audio/core/AudioEngine.ts

MIDI:    exportSoloToMidi                              src/utils/browserMidi.ts:29
          pitch = [64,59,55,50,45,40][note.string] + note.fret     src/utils/browserMidi.ts:39-40
```

**Важно:** и звук, и MIDI-экспорт считают высоту *из* `string`/`fret`. Значит
`string`/`fret` — это не «декоративная» разметка, а источник истины для
воспроизведения. Именно поэтому солвер переписывает их, а не добавляет рядом.

### 1.2. Другие пути генерации

| Путь | Файл:строка | Результат |
|---|---|---|
| «Гриф» → вкладка с ликом | `src/components/fretboard/Tablature.tsx:53` → `generateSmartLick` (`AIEngine.ts:432`) → `TablatureDisplay` (`Tablature.tsx:242`) | `Lick.notes` → солвер подключён |
| «Подсказки фраз» | `src/components/tools/PhraseSuggestionOverlay.tsx:55` → `getPhraseSuggestions` (`AIEngine.ts:1056`) | `PhraseSuggestion.notes` → солвер подключён |
| «Практика» / echo-фразы | `src/engines/PhraseEchoEngine.ts` | **вне скоупа** — своя логика позиции, покрыта тестом `src/engines/improvisation.test.ts:53` |
| Авто-таб аккордов | `src/components/tools/AutoTab.tsx:44` (`findFretForNote`) | **вне скоупа** — аккорды, не фразы |
| Аппликатура аккорда | `src/engines/FingeringEngine.ts` (`assignFingering`) | **вне скоупа** — это раскладка пальцев и баррэ для *аккорда*, не солвер фразы |

---

## 2. Существующие типы нот

### `LickNote` — `src/services/AIEngine.ts:202`

```ts
export interface LickNote {
  string: number;          // 0..5, 0 = высокая E
  fret: number | null;     // null = пауза
  duration?: string;
  isRest?: boolean;
  articulation?: string;
  technique?: Technique;         // 'hammer' | 'pull' | 'slide' | ...
  techniques?: GuitarTechnique[]; // { type: 'bend' | 'vibrato' | 'hammer-on' | ... }
  tiedToNext?: boolean;
  velocity?: number;
  accent?: boolean;
  graceNote?: { string: number; fret: number };
  bendAmount?: number;
  durationFactor?: number;
  legatoGroup?: number;
  isLegatoEnd?: boolean;
  // ДОБАВЛЕНО:
  pitch?: string;      // имя ноты ('C#') — источник истины о высоте
  position?: number;   // позиция левой руки (лад)
}
```

`SyncNote extends LickNote` (`src/services/AIEngine.ts:943`) добавляет
`beatStart` и `beatDuration`.

### `MelodyBeatEvent` — `src/types/song.ts:60`

```ts
export interface MelodyBeatEvent extends MusicBeatEvent {
  track: 'melody';
  pitch: string;        // имя ноты, напр. 'F#'
  string: number;
  fret: number | null;
  isRest: boolean;
  articulation?: 'none' | 'slide' | 'hammer' | ...;
  techniques?: GuitarTechnique[];
  accent?: boolean;
  duration?: string;
  // ДОБАВЛЕНО:
  position?: number;    // позиция левой руки (лад)
}
```

### Ответы на вопросы ТЗ

* **Есть ли `string` / `fret` / `position`?** — `string` и `fret` есть и были всегда;
  `position` **не было** ни в одном типе нот (в `VoicingGenerator.ts:37` есть
  `position`, но это позиция *аккорда*, другое поле).
* **Есть ли `techniques`?** — да: `GuitarTechnique[]` в обоих типах, плюс
  устаревшее строковое `technique` у `LickNote`.
* **Высота ноты.** У `MelodyBeatEvent` высота — имя ноты (питч-класс), у `LickNote`
  высоты не было: только `string` + `fret`. Поэтому в `LickNote` добавлено
  `pitch?: string` — без него солвер не знает, что играть.

---

## 3. Найденные «затыки»

Обозначения: **чинить** — исправлено в этой работе; **не трогать** — сознательно
оставлено как есть; **уточнить** — требует решения владельца продукта.

### 3.1. Жадный выбор аппликатуры вместо глобальной оптимизации

* `src/music/generators.ts:341` `chooseGuitarPosition()` — перебирает струны/лады и
  берёт лучший по локальной метрике (движение от предыдущей ноты + «тяга» к
  5-му ладу). Глобального оптимизатора нет: два соседних решения могут Together
  дать неиграбельный результат.
* `src/services/AIEngine.ts:237` `findFretForNote()` — ищет лад, ближайший к
  5-му, на *заданной* струне; положение руки не учитывает вовсе.

**Рекомендация: чинить.** → Реализован фингеринг-солвер (`src/ai/fingering/`)
с алгоритмом Витерби; обе эвристики сохранены и обёрнуты его результатом
(ТЗ: «не удалять существующие эвристики — только оборачивать»).

### 3.2. Фолбэк, подменяющий высоту ноты  ← **самый опасный**

* `src/music/generators.ts:363` — `return best ?? { string: 2, fret: 0, midi: GUITAR_OPEN_MIDI[2] }`.
  Если ни одна позиция не подошла, возвращается нота **не той высоты**, что
  запрошена. Имя ноты при этом остаётся прежним → в табулатуре и в звуке
  расходится то, что должно звучать.
* `src/services/AIEngine.ts:1368-1371` — аналогично: `if (fret < 0 || fret > 21) { fret = 5; currentString = 2; }`.

**Рекомендация: чинить.** → В генераторах высота теперь хранится явно
(`pitch`), а солвер считает высоту источником истины и всегда выдаёт пару
«струна+лад», звучащую именно этой нотой. Проверено тестом
`src/ai/fingering/__tests__/integration.test.ts` (питч-класс аппликатуры
совпадает с именем ноты для всех путей генерации).

### 3.3. Случайные скачки по струнам

* `src/services/AIEngine.ts:557` и `src/services/AIEngine.ts:1402` —
  `const newString = Math.floor(Math.random() * 4) + 1; if (Math.abs(newString - currentString) <= 2) currentString = newString;`
  Строка меняется случайно, допускается скачок через 2 струны в любую сторону —
  рука «прыгает» по грифу без musically осмысленной причины.
* `src/services/AIEngine.ts:1284` — стартовая строка всегда `2`.

**Рекомендация: чинить.** → Скачки оцениваются солвером: за скачок через 2+
струны в легато начисляется штраф (`stringJumpCost`), за позиционный разрыв —
`positionJumpCost`, за растяжку — `handSpanCost`.

### 3.4. Все ноты фразы зажаты на одну струну

* `src/services/AIEngine.ts:1075` и `1096` (`getPhraseSuggestions`) — арпеджио и
  пентатоника строятся **всегда на струне 2** (`findFretForNote(note, 2, 0, 21)`).
  Для широкого интервала это физически невозможно.
* `src/services/AIEngine.ts:985` и `1005` (`getSuggestedNotesForChord`) — та же
  история для подсказок аккордовых тонов.

**Рекомендация: чинить** (фразы) → солвер перебирает все струны.
**Рекомендация: не трогать** (`getSuggestedNotesForChord`) → это список
«аккордовых тонов для подсказки», а не фраза; перенос подсказки на другую
струну изменит смысл подсказки и её UI. Скоуп ТЗ — генерация фраз.

### 3.5. Форма 3-6-5-3 была зашита под ноту C

* `src/services/AIEngine.ts:1056+` (`getPhraseSuggestions`, фраза «3-6-5-3»):
  лады `[5, 8, 7, 5]` на струне 2 — это форма от корня C. Для аккорда Em она
  давала C–D#–D–C, то есть **чужую гармонию** (и бенд по чужой ноте).

**Рекомендация: чинить.** → Форма теперь привязана к корню аккорда
(интервалы 0 → +3 → +2 → 0 от корня), лады считаются от найденного лада корня.
Покрыто тестом «anchors the 3-6-5-3 phrase suggestion to the chord root».

### 3.5a. Аккордовые тоны «проваливались» на октаву вниз

* `src/services/AIEngine.ts:1075` — арпеджио строилось как
  `findFretForNote(note, 2, 0, 21)` для каждой ноты отдельно. Для G на 3-й струне
  это даёт лад 0 (G3), потому что `findFretForNote` ищет лад, ближайший к 5-му:
  получалось C4 → E4 → **G3**, то есть «арпеджио» с прыжком на октаву вниз.

**Рекомендация: чинить.** → Лады считаются от лада корня плюс интервал
аккордовой тоны (интервальный шаг), поэтому октава сохраняется. Покрыто тестом
«keeps the arpeggio suggestion ascending inside one octave».

### 3.6. Жёсткий диапазон MIDI в мелодии аранжировки

* `src/music/generators.ts:349` — `if (midi < 55 || midi > 81 ...) continue;`
  Мелодия ограничена диапазоном G3–A5. Это осознанное ограничение регистра,
  не баг.

**Рекомендация: не трогать.** → Солвер использует исходную октаву как «якорь»
(`allowOctaveShift: false` по умолчанию), поэтому регистр не меняется. Для
мелодии дополнительно задан `maxFret: 18` (`src/music/generators.ts:181`),
чтобы сохранить прежние границы ладов.

### 3.7. Отсутствие понятия позиции левой руки

* Ни в `LickNote`, ни в `MelodyBeatEvent` не было поля `position`.

**Рекомендация: чинить** → добавлено опциональное поле `position` (лад позиции
руки), солвер считает его как нижнюю медиану ладов в окне ±3 ноты
(`computePositions`, `src/ai/fingering/viterbi.ts`).

### 3.8. Дублирующий движок `FingeringEngine`  ← **уточнить**

* `src/engines/FingeringEngine.ts` — `assignFingering()` раскладывает пальцы и
  баррэ для **аккорда** (массив ладов по струнам). Это не то же самое, что
  солвер фразы: другой вход (аккорд, а не последовательность нот), другой
  выход (пальцы/баррэ, а не пара «струна+лад»).

**Рекомендация: не трогать.** → Это другой домен (аккорды), он не конфликтует
с новым модулем: имена не пересекаются, общий код не дублируется. При желании
его можно переименовать в `ChordFingeringEngine`, но это косметика вне скоупа.

### 3.9. Отсутствие тестовой инфраструктуры для React-компонентов

* В проекте нет `@testing-library/react`, `jsdom` и любых тестов на `.tsx`.
  Тесты лежат рядом с исходниками (`src/music/coordinator.test.ts`) и запускаются
  через `vitest` (`npm test` → `vitest run`), конфиг тестов в `vite.config.ts`
  отсутствует — работают дефолты vitest.

**Рекомендация: чинить (без новых зависимостей).** → ТЗ запрещает добавлять npm-зависимости
без согласования, поэтому компонентный тест `SoloGenerator.test.tsx` заменён на
интеграционный тест **движка** (`src/ai/fingering/__tests__/integration.test.ts`):
он проверяет, что генераторы отдают играбельные ноты с корректной высотой и
позицией. Проверка самого рендера не требует RTL: `TablatureDisplay` — чистая
функция от `LickNote[]`.

### 3.10. Прочее (не чинил, осознанно)

* `src/components/tools/AutoTab.tsx:44` — авто-таб **аккордов** через
  `findFretForNote`: вне скоупа (не фразы).
* `src/engines/PhraseEchoEngine.ts` — фразы режима практики со своей логикой
  позиции; покрыты тестом, в скоуп ТЗ не входят.
* `src/engines/VoicingGenerator.ts` — позиции аккордовых аппликатур; другой домен.
* `src/services/AIEngine.ts:973` `getSuggestedNotesForChord` — см. 3.4.

---

## 4. Табулатурный рендер

**Рендер есть**: `src/components/fretboard/TablatureDisplay.tsx:17`.

Как получает `string`/`fret`:
* на вход принимает `notes: LickNote[]` (`:6-15`);
* строка рисуется как `startY + note.string * stringSpacing` (`:179`) — то есть
  `string` это индекс строки 0..5 сверху вниз, `0 = высокая E`;
* лад рисуется цифрой `note.fret` (`:314`);
* длительность/техники берутся из `duration`, `technique`, `techniques`.

Т.е. рендер **уже готов** потреблять новые `string`/`fret` — менять его не нужно,
и в скоуп ТЗ (редизайн UI) он не входит. Поле `position` рендер не показывает:
это отдельная фича, здесь не реализовывалась.

Следствие для солвера: значение `string` обязано оставаться **0-индексированным**,
иначе табулатура нарисуется неверно. Этим и объясняется расхождение с формулировкой
ТЗ («1..6»).

---

## 5. Тесты, которые могли сломаться

| Файл | Что проверяет | Риск | Итог |
|---|---|---|---|
| `src/music/coordinator.test.ts:323-328` | лады мелодии в диапазоне `0..18` | солвер мог бы вывести лад за пределы грифа | ✅ учтено: `MELODY_FINGERING_OPTIONS.maxFret = 18` (`src/music/generators.ts:181`) |
| `src/music/coordinator.test.ts:211`, `:313` | детерминизм `generateMelodyEvents` | `Math.random` в солвере сломал бы детерминизм | ✅ солвер детерминирован (сортировки со стабильным ключом, без `Math.random`) |
| `src/music/coordinator.test.ts:226-246` | подписи мелодии по `pitch` и таймингу | солвер меняет только `string`/`fret`, `pitch` не трогает | ✅ без изменений |
| `src/music/coordinator.test.ts:212-213` | доля нот с техниками ≥ 0.2, ≥ 3 типов техник | солвер меняет аппликатуру до назначения техник → меняются условия для хаммер-она/пул-оффа | ✅ проходит (финальный проход `applyMelodyTechniques` добирает долю техник) |
| `src/music/coordinator.test.ts:300`, `:319`, `:322` | сильные доли попадают в аккордовые тоны, финал — тоника | высота не меняется | ✅ без изменений |
| `src/music/coordinator.test.ts:498-517` | экспорт MIDI таймингов | зависит от `string`/`fret` | ✅ проходит |
| `src/engines/improvisation.test.ts:53` | фразы практики в одной позиции | движок `PhraseEchoEngine` не трогали | ✅ без изменений |
| `src/engines/voicingEngines.test.ts`, `src/music/guitarPitchMotion.test.ts`, `src/utils/easterEggs.test.ts` | аккордовые аппликатуры, звуковое движение, пасхалки | не связаны с фингерингом | ✅ без изменений |
| — | новые: `src/ai/fingering/__tests__/fingering.test.ts` (18 тестов), `src/ai/fingering/__tests__/integration.test.ts` (9 тестов) | — | ✅ зелёные |

Итог прогона: `npm test` → **77 тестов, 7 файлов, все зелёные** (50 существующих
+ 27 новых). `npm run build` → успешно, `npm run lint` → 0 ошибок, новых
предупреждений нет.

---

## 6. Что было изменено

### Новые файлы

| Файл | Назначение |
|---|---|
| `src/config/fingering.ts` | Опции солвера, `STANDARD_TUNING`, `DEFAULT_FINGERING_OPTIONS`, флаг `ENABLE_FINGERING_SOLVER` |
| `src/ai/fingering/types.ts` | `FingeringNote` (роль `NoteEvent` из ТЗ), `FretboardPosition`, `TransitionContext` |
| `src/ai/fingering/notesOnFretboard.ts` | `getPossiblePositions`, `getPossiblePositionsByPitchClass`, `snapToPlayable`, конвертация имени ноты ↔ MIDI |
| `src/ai/fingering/costs.ts` | Функции стоимости перехода и константа `FINGERING_WEIGHTS` |
| `src/ai/fingering/viterbi.ts` | `solveFingering`, `solveFingeringDetailed`, `solveWithCandidates`, `computePositions` |
| `src/ai/fingering/apply.ts` | Адаптеры к репозиторным типам нот (`applyFingeringToNotes`) и определение легато |
| `src/ai/fingering/index.ts` | Публичные реэкспорты модуля |
| `src/ai/fingering/__tests__/fingering.test.ts` | 18 юнит-тестов солвера |
| `src/ai/fingering/__tests__/integration.test.ts` | 9 интеграционных тестов на генераторы |

### Изменённые файлы

| Файл | Изменение |
|---|---|
| `src/types/song.ts` | `MelodyBeatEvent.position?: number` (аддитивно) |
| `src/services/AIEngine.ts` | `LickNote.pitch?`, `LickNote.position?`; хелпер `applyFingeringToLickNotes`; солвер подключён в `generateSmartLick`, `getPhraseSuggestions`, `generateSynchronizedSolo`; фраза 3-6-5-3 привязана к корню аккорда |
| `src/music/generators.ts` | Солвер подключён в `generateMelodyEvents` (до назначения техник); `MELODY_FINGERING_OPTIONS` |
| `src/components/tools/SoloGenerator.tsx` | `fingerNotes()` — солвер + мягкое предупреждение; в таб передаются `pitch`/`position` |
| `src/locales/ru.ts`, `src/locales/en.ts` | Строки `fingeringWarning` |

### Чего сознательно не делал

* Не менял аудиодвижок (`src/audio/**`, `src/services/AudioManager.ts`) — по ТЗ.
* Не переписывал LLM-промпты — по ТЗ (их в проекте и нет: «AI» здесь — локальные
  эвристики).
* Не добавлял npm-зависимостей — по ТЗ.
* Не удалял ни одной существующей эвристики генерации — по ТЗ.
* Не менял рендер табулатуры и общий UI — по ТЗ.

---

## 7. Связанный аудит

Аудит установки **тоники в квинтовом круге** и её зависимостей по приложению
(отдельная задача в том же репозитории) — в [AUDIT-TONIC.md](./AUDIT-TONIC.md).

---

## 8. Человекообразная мелодия: открытые струны, легато, приёмы, «прыжок» окна

Задача: мелодия звучит не по-гитарски (перекос в открытые струны, однотипные
рисунки, некачественные приёмы), а нажатие «СГЕНЕРИРОВАТЬ» в соло-генераторе
сдвигает вёрстку.

### 8.1. Открытые струны

| Где | Было | Стало |
|---|---|---|
| `src/config/fingering.ts` `DEFAULT_RESOLVED` | `allowOpenStrings: true`, `preferredPositions: [0, 2, 5, 7, 9]` | `allowOpenStrings: false`, `preferredPositions: [2, 5, 7, 9]` |
| `src/music/generators.ts` `chooseGuitarPosition` | штрафа за лад 0 не было | `openStringCost = 3` — открытая струна в мелодии почти не выбирается |

Ладу 0 больше не выгодно быть «позицией руки». Открытая струна остаётся
доступной как осознанный акцент: вернуть её можно опцией
`allowOpenStrings: true`.

### 8.2. Удержание позиции — основа гитарности

`chooseGuitarPosition` переписан: он получает **предыдущую позицию** (струна +
лад), а не только высоту. Кандидат на той же струне получает бонус тем больший,
чем меньше шаг по ладам (1–4 лада — сильный, 5–7 — слабый); уход на другую
струну при возможности остаться — штраф.

Дополнительно:

* `maxPositionJump: 5 → 3` (`src/config/fingering.ts`) — рука не «прыгает» по грифу;
* `FINGERING_WEIGHTS.positionJump: 1.5 → 2.5`, `stringJump: 0.5 → 1.2`
  (`src/ai/fingering/costs.ts`);
* `stringJumpCost` штрафует **любой** перенос струны в легато (а не только через
  2+ струны), `sameStringPenalty` в легато не штрафует повтор струны — иначе
  солвер разбрасывает фразы и хаммер-оны исчезают;
* `detectLegatoFromPositions` считает легато шаг 1–4 лада (было 1–2) — ровно то
  же правило, по которому ставятся приёмы.

#### Комфортная высота позиции

Бонус за удержание позиции неизбежно уводит руку вверх: стоит один раз
зацепиться за нижнюю струну — и дальше ноты ложатся всё выше (средний лад
вырос с 6–7 до 8–10, а на проде появились лады 21–23). Причина — в том, что
«красота табулатуры» никто не учитывал: та же нота звучит и на 7-м ладу
высокой струны, и на 17-м ладу нижней.

Поэтому добавлена «комфортная позиция»:

* `comfortFret: 12` (новая опция солвера, `src/config/fingering.ts`) — выше
  12-го лада позиция считается неудобной;
* `highFretCost` (`src/ai/fingering/costs.ts`) — штраф 0.6 за каждый лад выше
  комфортного, входит и в `transitionCost`, и в `initialPositionCost`;
* `comfortCost` (`src/music/generators.ts`) — то же самое при первичном выборе
  аппликатуры, плюс небольшой штраф за лады ниже 2-го;
* бонус за ту же струну уменьшен с 1.6 до 1.2 — удержание позиции теперь
  переигрывает «неудобство» на пару ладов, но не заставляет ползти вверх.

Результат: средний лад 7.0–8.7 (как в базовой версии), доля нот выше 12-го
лада — 0.6–8.9 %, максимум — 18. Легато при этом сохранилось.

#### Единый диапазон ладов

Второй проход солвера в соло-генераторе (`applyFingeringToLickNotes`) работал
с `maxFret: 24`, а первый (в генераторе) — с `maxFret: 18`. Из-за этого
повторная переаппликатура выносила ноты на верхние лады и ломала позицию,
рассчитанную генератором. Теперь оба прохода используют общие опции
`MELODY_FINGERING_OPTIONS` (`src/config/fingering.ts`).

### 8.3. Связность фразы

Живой игрок не поднимает палец заранее: нота держится до начала следующей.
После генерации фразы малые паузы (до 0.3 доли) закрываются — нота продлевается
до следующей. Паузы длиннее остаются: это «вдох» перед следующей мыслью.
Рест при этом обрывает цепочку легато и в солвере, и в генераторе приёмов.

### 8.4. Правила приёмов

`applyMelodyTechniques` переписан по правилам, а не «для процента»:

| Приём | Условие |
|---|---|
| вибрато | нота от 0.5 доли, вероятность растёт с длиной; короткие ноты — без неё |
| хаммер-он / пул-офф | та же струна, шаг 1–4 лада, целевая нота в гамме, нота без паузы перед собой |
| слайд | та же струна, шаг 2–7 ладов, обе ноты в гамме, есть реальная предыдущая нота |
| бенд | лад от 5-го, нота от 0.5 доли, цель бенда (тон/полутон выше) попадает в гамму или в аккорд |

Слайд и хаммер-он теперь конкурируют за одну пару нот (раньше слайд был
недостижим на шагах 2–4 лада). Добор техник — только вибрато на реально длинных
нотах; искусственных слайдов больше нет.

### 8.5. Звучание приёмов

* `src/music/guitarPitchMotion.ts`: `GuitarPitchMotion` получил `riseDuration`
  и `release`; бенд тянется 0.12–0.3 с и отпускается (bend-and-release),
  слайд — 0.04–0.14 с.
* `src/services/AudioManager.ts`: на семпле высоту изменить нельзя, поэтому для
  бенда и слайда играется **только синтезированный голос** (иначе слышно две
  разные ноты); вибрато — семпл даёт атаку щипка, синтез — саму вибрацию.

### 8.6. Прыжок окна

Причина: `executeGeneration` делал `setSoloData(null)` и `setTips([])`. Табулатура,
микшер и подсказки исчезали из потока → высота страницы менялась → прокрутка
и элементы над кнопкой смещались.

Что сделано:

* старый результат во время генерации остаётся на месте (приглушён
  `opacity: 0.5`, `pointerEvents: none`);
* кнопке генерации задана фиксированная ширина (`minWidth: 190px`), чтобы смена
  подписи «СГЕНЕРИРОВАТЬ» → «ГЕНЕРАЦИЯ» не сдвигала соседние кнопки;
* предупреждение `fingeringWarning` вынесено из потока в фиксированный тост
  (`position: fixed`, `var(--z-toast)`, `var(--shadow-lg)`).

Проверка в браузере: `scrollTop` контейнера и положение кнопки не меняются ни
в момент нажатия, ни после генерации.

### 8.7. Тесты

`src/music/melodyRealism.test.ts` — 9 тестов: отсутствие открытых струн во всех
жанрах и режимах, правила хаммер-она/пул-оффа, старт слайда с реальной ноты,
правила бенда, вибрато только на длинных нотах, отсутствие повтора рисунка в
соседних фразах, удержание позиции, связность фразы, разнообразие приёмов.
