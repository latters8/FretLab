// src/components/layout/SoundSchemeSelect.tsx
//
// Переключатель звуковой схемы.
//
// Схема — набор образцов для каждого инструмента (гитара, аккорды,
// барабаны, бас). Она действует на все звуки сайта сразу: переключение
// пересоздаёт сэмплеры в аудиослое, и гриф, соло-генератор, тренажёр
// слуха и легендарные соли звучат по-новому.

import { useEffect, useState } from 'react';
import type React from 'react';
import { audioManager } from '../../services/AudioManager';
import { SOUND_SCHEMES, readStoredSoundSchemeId } from '../../services/soundSchemes';
import { useTranslation } from '../../context/LocaleContext';

const SoundSchemeSelect: React.FC = () => {
  const { t, locale } = useTranslation();
  const [schemeId, setSchemeId] = useState<string>(() => readStoredSoundSchemeId());
  const [isSwitching, setIsSwitching] = useState(false);

  useEffect(() => {
    // Схема из хранилища применяется к звуку сразу при загрузке страницы.
    if (schemeId === audioManager.soundScheme.id) return;
    setIsSwitching(true);
    audioManager
      .setSoundScheme(schemeId)
      .catch(err => console.warn('Не удалось переключить звуковую схему:', err))
      .finally(() => setIsSwitching(false));
  }, [schemeId]);

  const activeScheme = SOUND_SCHEMES.find(scheme => scheme.id === schemeId) ?? SOUND_SCHEMES[0];

  return (
    <label className="header-meta-item">
      <span className="header-meta-label">{t.soundScheme.label}</span>
      <select
        className="fl-select header-meta-select header-meta-select--scheme"
        value={schemeId}
        onChange={event => setSchemeId(event.target.value)}
        disabled={isSwitching}
        aria-label={t.soundScheme.label}
        title={locale === 'ru' ? activeScheme.hintRu : activeScheme.hintEn}
      >
        {SOUND_SCHEMES.map(scheme => (
          <option key={scheme.id} value={scheme.id}>
            {locale === 'ru' ? scheme.titleRu : scheme.titleEn}
          </option>
        ))}
      </select>
    </label>
  );
};

export default SoundSchemeSelect;
