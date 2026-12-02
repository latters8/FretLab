export interface ChordScaleRecommendation {
  scaleId: string;
  whyEn: string;
  whyRu: string;
}

export const CHORD_SCALE_MAP: Record<string, ChordScaleRecommendation[]> = {
  maj7: [
    { scaleId: 'major', whyEn: 'The stable, in-key choice.', whyRu: 'Устойчивый выбор в тональности.' },
    { scaleId: 'lydian', whyEn: 'The raised fourth adds a bright #11 colour.', whyRu: 'Повышенная IV ступень добавляет светлую краску #11.' },
    { scaleId: 'major-pentatonic', whyEn: 'A compact set of consonant notes.', whyRu: 'Компактный набор благозвучных нот.' },
  ],
  m7: [
    { scaleId: 'dorian', whyEn: 'The natural sixth gives a flexible minor sound.', whyRu: 'Натуральная VI ступень даёт гибкое минорное звучание.' },
    { scaleId: 'minor', whyEn: 'A darker, natural-minor colour.', whyRu: 'Более тёмная краска натурального минора.' },
    { scaleId: 'phrygian', whyEn: 'The flat second creates a darker edge.', whyRu: 'Пониженная II ступень добавляет мрачный оттенок.' },
    { scaleId: 'pentatonic', whyEn: 'A concise rock and blues vocabulary.', whyRu: 'Короткий словарь для рока и блюза.' },
  ],
  '7': [
    { scaleId: 'mixolydian', whyEn: 'The natural dominant scale.', whyRu: 'Естественный лад для доминантсептаккорда.' },
    { scaleId: 'altered', whyEn: 'For strong altered tension resolving to a target chord.', whyRu: 'Для сильного альтерированного напряжения с разрешением.' },
    { scaleId: 'lydian-dominant', whyEn: 'Adds a raised fourth over the dominant.', whyRu: 'Добавляет повышенную IV ступень над доминантой.' },
    { scaleId: 'whole-tone', whyEn: 'A symmetrical colour for augmented dominants.', whyRu: 'Симметричная краска для увеличенной доминанты.' },
    { scaleId: 'bebop-dominant', whyEn: 'An extra passing tone supports flowing eighth-note lines.', whyRu: 'Дополнительная проходящая нота помогает ровным линиям восьмыми.' },
  ],
  m7b5: [
    { scaleId: 'locrian', whyEn: 'The diatonic half-diminished sound.', whyRu: 'Диатоническое звучание полууменьшённого аккорда.' },
    { scaleId: 'locrian-sharp2', whyEn: 'A softer second degree than Locrian.', whyRu: 'Более мягкая II ступень, чем в Локрийском.' },
  ],
  dim7: [
    { scaleId: 'diminished-whole-half', whyEn: 'The symmetrical scale matches a diminished seventh chord.', whyRu: 'Симметричная гамма соответствует уменьшённому септаккорду.' },
  ],
  mMaj7: [
    { scaleId: 'melodic_minor', whyEn: 'The chord is built from melodic minor.', whyRu: 'Аккорд строится на мелодическом миноре.' },
    { scaleId: 'harmonic_minor', whyEn: 'A darker option with a leading tone.', whyRu: 'Более тёмный вариант с вводным тоном.' },
  ],
  '7alt': [
    { scaleId: 'altered', whyEn: 'The scale contains the common altered extensions.', whyRu: 'В гамме есть типичные альтерированные надстройки.' },
    { scaleId: 'diminished-half-whole', whyEn: 'A symmetrical b9/#9 dominant option.', whyRu: 'Симметричный вариант доминанты с b9/#9.' },
  ],
};

export const getChordScaleRecommendations = (quality: string): ChordScaleRecommendation[] => {
  const normalized = quality.toLowerCase();
  if (normalized.includes('alt') || normalized.includes('b9') || normalized.includes('#9')) return CHORD_SCALE_MAP['7alt'];
  if (normalized.includes('m7b5') || normalized.includes('ø')) return CHORD_SCALE_MAP.m7b5;
  if (normalized.includes('dim7') || normalized.includes('°7')) return CHORD_SCALE_MAP.dim7;
  if (normalized.includes('mmaj7') || normalized.includes('m(maj7)')) return CHORD_SCALE_MAP.mMaj7;
  if (normalized.includes('maj7')) return CHORD_SCALE_MAP.maj7;
  if (normalized.includes('m7') || /m(?:in)?$/.test(normalized)) return CHORD_SCALE_MAP.m7;
  if (normalized.includes('7')) return CHORD_SCALE_MAP['7'];
  return CHORD_SCALE_MAP.maj7;
};
