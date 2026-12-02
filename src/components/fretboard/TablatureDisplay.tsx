// src/components/fretboard/TablatureDisplay.tsx

import type React from 'react';
import { type LickNote } from '../../services/AIEngine';

interface TablatureDisplayProps {
  notes: LickNote[];
  activeStep?: number;
  isGenerating?: boolean;
  height?: number;
  noteSpacing?: number;
  showStrings?: boolean;
  showFretNumbers?: boolean;
  compact?: boolean;
}

const TablatureDisplay: React.FC<TablatureDisplayProps> = ({
  notes,
  activeStep = -1,
  isGenerating = false,
  height = 200,
  noteSpacing = 85,
  showStrings = true,
  showFretNumbers = true,
  compact = false
}) => {
  const stringSpacing = compact ? 20 : 26; 
  const startY = compact ? 30 : 45;
  const startX = compact ? 60 : 80;
  const noteSize = compact ? 24 : 32; 

  // ============================================
  // 🔥 РАСШИРЕННАЯ ФУНКЦИЯ ДЛИТЕЛЬНОСТЕЙ
  // ============================================
  const getDurationInfo = (duration: string) => {
    // Нормализация: убираем 'n' если есть
    const normalized = duration.replace('n', '');
    
    const durationMap: Record<string, { value: number; flagCount: number; label: string }> = {
      // Полные названия
      'whole': { value: 4, flagCount: 0, label: 'whole' },
      'half': { value: 2, flagCount: 0, label: 'half' },
      'quarter': { value: 1, flagCount: 0, label: 'quarter' },
      'eighth': { value: 0.5, flagCount: 1, label: 'eighth' },
      'sixteenth': { value: 0.25, flagCount: 2, label: 'sixteenth' },
      'thirtysecond': { value: 0.125, flagCount: 3, label: 'thirtysecond' },
      
      // Числовые форматы (Tone.js)
      '1': { value: 4, flagCount: 0, label: 'whole' },
      '2': { value: 2, flagCount: 0, label: 'half' },
      '4': { value: 1, flagCount: 0, label: 'quarter' },
      '8': { value: 0.5, flagCount: 1, label: 'eighth' },
      '16': { value: 0.25, flagCount: 2, label: 'sixteenth' },
      '32': { value: 0.125, flagCount: 3, label: 'thirtysecond' },
      
      // Форматы с 'n' на конце
      '1n': { value: 4, flagCount: 0, label: 'whole' },
      '2n': { value: 2, flagCount: 0, label: 'half' },
      '4n': { value: 1, flagCount: 0, label: 'quarter' },
      '8n': { value: 0.5, flagCount: 1, label: 'eighth' },
      '16n': { value: 0.25, flagCount: 2, label: 'sixteenth' },
      '32n': { value: 0.125, flagCount: 3, label: 'thirtysecond' },
      '1.': { value: 6, flagCount: 0, label: 'dotted-whole' },
      '2.': { value: 3, flagCount: 0, label: 'dotted-half' },
      '4.': { value: 1.5, flagCount: 0, label: 'dotted-quarter' },
      '8.': { value: 0.75, flagCount: 1, label: 'dotted-eighth' },
      '16.': { value: 0.375, flagCount: 2, label: 'dotted-sixteenth' },
      '32.': { value: 0.1875, flagCount: 3, label: 'dotted-thirtysecond' },
      'dotted-whole': { value: 6, flagCount: 0, label: 'dotted-whole' },
      'dotted-half': { value: 3, flagCount: 0, label: 'dotted-half' },
      'dotted-quarter': { value: 1.5, flagCount: 0, label: 'dotted-quarter' },
      'dotted-eighth': { value: 0.75, flagCount: 1, label: 'dotted-eighth' },
      'dotted-sixteenth': { value: 0.375, flagCount: 2, label: 'dotted-sixteenth' },
      'dotted-thirtysecond': { value: 0.1875, flagCount: 3, label: 'dotted-thirtysecond' },
      '8t': { value: 1 / 3, flagCount: 1, label: 'triplet-eighth' },
      '16t': { value: 1 / 6, flagCount: 2, label: 'triplet-sixteenth' },
    };
    
    // Сначала ищем по нормализованному имени, потом по исходному
    const result = durationMap[normalized] || durationMap[duration] || { value: 1, flagCount: 0, label: 'quarter' };
    
    // Для отладки (раскомментировать если нужно)
    // console.log(`Duration: ${duration} → flagCount: ${result.flagCount}`);
    
    return result;
  };

  // ============================================
  // 🔥 РАСШИРЕННАЯ ФУНКЦИЯ ЦВЕТА
  // ============================================
  const getDurationColor = (duration: string, isActive: boolean) => {
    if (isActive) return 'var(--accent)';
    
    const normalized = duration.replace('n', '');
    
    const colors: Record<string, string> = {
      'whole': '#9b59b6',
      '1': '#9b59b6',
      'half': '#4d96ff',
      '2': '#4d96ff',
      'quarter': '#6bcb77',
      '4': '#6bcb77',
      'eighth': '#ffd93d',
      '8': '#ffd93d',
      '8.': '#ffd93d',
      '8t': '#ffd93d',
      'sixteenth': '#ff6b6b',
      '16': '#ff6b6b',
      '16.': '#ff6b6b',
      '16t': '#ff6b6b',
      'thirtysecond': '#ff4757',
      '32': '#ff4757',
      '32.': '#ff4757',
      'dotted-whole': '#9b59b6',
      'dotted-half': '#4d96ff',
      'dotted-quarter': '#6bcb77',
      'dotted-eighth': '#ffd93d',
      'dotted-sixteenth': '#ff6b6b',
      'dotted-thirtysecond': '#ff4757',
      '1.': '#9b59b6',
      '2.': '#4d96ff',
      '4.': '#6bcb77',
    };
    
    return colors[normalized] || colors[duration] || '#6bcb77';
  };

  if (!notes || notes.length === 0) {
    return (
      <div style={{ 
        color: 'var(--text-muted)', fontWeight: 800, fontSize: '14px', 
        textAlign: 'center', padding: '40px 0', border: '1px dashed var(--border-color)', 
        borderRadius: '8px', background: 'var(--bg-secondary)' 
      }}>
        {isGenerating ? 'GENERATING...' : 'NO DATA AVAILABLE'}
      </div>
    );
  }

  const totalWidth = startX + notes.length * noteSpacing + 100;

  return (
    <div style={{ 
      width: '100%', overflowX: 'auto', background: 'var(--bg-panel)', 
      borderRadius: '8px', border: '1px solid var(--border-color)', position: 'relative' 
    }}>
      {isGenerating && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,16,20,0.8)', backdropFilter: 'blur(4px)', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontWeight: 900, letterSpacing: '2px' }}>
          ANALYZING FRETBOARD...
        </div>
      )}

      <svg width={totalWidth} height={height} style={{ minWidth: '100%', display: 'block' }}>
        {/* Линии струн */}
        {showStrings && [0, 1, 2, 3, 4, 5].map((i) => (
          <g key={`string-${i}`}>
            <line 
              x1={startX - 30} y1={startY + i * stringSpacing} 
              x2={totalWidth - 30} y2={startY + i * stringSpacing} 
              stroke="var(--border-color)" strokeWidth="1.5" 
            />
            {['e', 'B', 'G', 'D', 'A', 'E'].map((note, idx) => (
              i === idx && (
                <text 
                  key={`name-${idx}`} 
                  x={startX - 45} y={startY + idx * stringSpacing + 4} 
                  fill="var(--text-muted)" fontSize="14" fontWeight="800" fontFamily="monospace"
                >
                  {note}
                </text>
              )
            ))}
          </g>
        ))}

        {/* Ноты */}
        {notes.map((note, index) => {
          const x = startX + index * noteSpacing;
          const y = startY + note.string * stringSpacing;
          const isActive = index === activeStep;
          const isAccent = note.accent;
          const techniqueTypes = note.techniques?.map(technique => technique.type) ?? [];
          const isMuted = note.technique === 'mute' || note.technique === 'ghost';
          const isHammerOn = note.technique === 'hammer' || techniqueTypes.includes('hammer-on');
          const isPullOff = note.technique === 'pull' || techniqueTypes.includes('pull-off');
          const isLegato = note.technique === 'hammer' || note.technique === 'pull' ||
            techniqueTypes.includes('hammer-on') || techniqueTypes.includes('pull-off') ||
            techniqueTypes.includes('legato');
          const techniqueLabel = [
            isHammerOn ? 'h' : '',
            isPullOff ? 'p' : '',
            techniqueTypes.includes('legato') && !isHammerOn && !isPullOff ? 'leg.' : '',
            techniqueTypes.includes('harmonic') ? 'harm.' : '',
            techniqueTypes.includes('palm-mute') ? 'P.M.' : '',
          ].filter(Boolean).join(' ');
          
          // Получаем информацию о длительности
          const durationInfo = getDurationInfo(note.duration || 'quarter');
          const durationColor = getDurationColor(note.duration || 'quarter', isActive);
          const flagCount = durationInfo.flagCount;
          //const isFilled = durationInfo.value <= 1;
          const isWhole = durationInfo.value >= 4;
          
          if (note.isRest) {
            return (
              <g key={index} style={{ transition: 'all 0.2s', opacity: isActive ? 1 : 0.6 }}>
                <rect x={x - 8} y={startY + 2.5 * stringSpacing - 10} width="16" height="20" fill="var(--text-muted)" rx="2" opacity="0.3" />
                {isActive && <circle cx={x} cy={startY + 2.5 * stringSpacing} r="18" fill="var(--accent)" opacity="0.2" />}
              </g>
            );
          }

          const stemBottomY = startY + 6 * stringSpacing + (compact ? 10 : 15);
          const stemDirection = note.string <= 2 ? 'up' : 'down';
          const stemX = x + (stemDirection === 'up' ? 6 : -6);
          const stemStartY = y + 12;
          const stemEndY = stemBottomY;

          return (
            <g key={index} style={{ transition: 'all 0.1s', opacity: isMuted ? 0.6 : 1 }}>
              
              {/* ===== ШТИЛЬ ===== */}
              {!isWhole && (
                <line 
                  x1={stemX} y1={stemStartY} 
                  x2={stemX} y2={stemEndY} 
                  stroke={isActive ? "var(--accent)" : durationColor} 
                  strokeWidth="2.5" 
                  strokeLinecap="round"
                />
              )}

              {/* ===== ФЛАЖКИ (ХВОСТИКИ) ===== */}
              {flagCount === 1 && (
                <path
                  d={`M ${stemX + 2} ${stemEndY} Q ${stemX + 14} ${stemEndY - 6} ${stemX + 12} ${stemEndY + 8}`}
                  fill="none"
                  stroke={isActive ? "var(--accent)" : durationColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
              {flagCount === 2 && (
                <>
                  <path
                    d={`M ${stemX + 2} ${stemEndY} Q ${stemX + 14} ${stemEndY - 6} ${stemX + 12} ${stemEndY + 8}`}
                    fill="none"
                    stroke={isActive ? "var(--accent)" : durationColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${stemX + 3} ${stemEndY + 12} Q ${stemX + 15} ${stemEndY + 6} ${stemX + 13} ${stemEndY + 20}`}
                    fill="none"
                    stroke={isActive ? "var(--accent)" : durationColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </>
              )}
              {flagCount === 3 && (
                <>
                  <path
                    d={`M ${stemX + 2} ${stemEndY} Q ${stemX + 14} ${stemEndY - 6} ${stemX + 12} ${stemEndY + 8}`}
                    fill="none"
                    stroke={isActive ? "var(--accent)" : durationColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${stemX + 3} ${stemEndY + 12} Q ${stemX + 15} ${stemEndY + 6} ${stemX + 13} ${stemEndY + 20}`}
                    fill="none"
                    stroke={isActive ? "var(--accent)" : durationColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${stemX + 4} ${stemEndY + 24} Q ${stemX + 16} ${stemEndY + 18} ${stemX + 14} ${stemEndY + 32}`}
                    fill="none"
                    stroke={isActive ? "var(--accent)" : durationColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </>
              )}

              {/* Фон цифры */}
              <rect
                x={x - noteSize / 2}
                y={y - noteSize / 2}
                width={noteSize}
                height={noteSize}
                fill={isActive ? 'var(--bg-primary)' : `${durationColor}20`}
                stroke={durationColor}
                strokeWidth={isActive ? 1.5 : 1}
                rx="4"
              />

              {/* Подсветка активной ноты */}
              {isActive && (
                <circle cx={x} cy={y} r={noteSize/2 + 6} fill="var(--accent)" opacity="0.2" style={{ filter: 'drop-shadow(0 0 16px var(--accent))' }} />
              )}

              {/* Цифра лада */}
              {showFretNumbers ? (
                <text 
                  x={x} y={y + (compact ? 5 : 6)} 
                  fill={isActive ? 'var(--text-primary)' : (isLegato ? '#9be9bd' : (note.technique && note.technique !== 'none' && note.technique !== 'mute' ? durationColor : techniqueTypes.length > 0 ? durationColor : 'var(--text-primary)'))}
                  fontSize={isActive ? "20" : "18"} 
                  fontWeight={900} 
                  fontFamily="monospace" 
                  textAnchor="middle"
                >
                  {isMuted ? '×' : note.fret}
                </text>
              ) : (
                <circle cx={x} cy={y} r={isAccent ? 6 : 4} fill={isActive ? "var(--accent)" : "var(--text-primary)"} />
              )}

              {/* Техники */}
              {(note.technique === 'vibrato' || techniqueTypes.includes('vibrato')) && (
                <path d={`M ${x-8} ${y-18} Q ${x-4} ${y-22} ${x} ${y-18} T ${x+8} ${y-18}`} fill="transparent" stroke="var(--accent)" strokeWidth="2"/>
              )}
              {(note.technique === 'slide' || techniqueTypes.includes('slide')) && (
                <line x1={x-15} y1={y-8} x2={x-5} y2={y-15} stroke="var(--text-primary)" strokeWidth="2"/>
              )}
              {(note.technique === 'bend' || techniqueTypes.includes('bend')) && (
                <path d={`M ${x} ${y-15} Q ${x+5} ${y-25} ${x+12} ${y-25}`} fill="transparent" stroke="var(--text-primary)" strokeWidth="2" markerEnd="url(#arrow)"/>
              )}
              {techniqueLabel && (
                <text
                  x={x + noteSize / 2 + 3}
                  y={y - noteSize / 2}
                  fill="var(--text-primary)"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {techniqueLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default TablatureDisplay;