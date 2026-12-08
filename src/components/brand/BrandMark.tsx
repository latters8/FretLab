// src/components/brand/BrandMark.tsx
//
// Знак FretLab: светящийся сквирл и четыре глянцевые полосы эквалайзера.
// Геометрия — в ./brandGeometry, цвета берутся из темы (--accent,
// --brand-bright, --brand-deep), поэтому знак одинаково хорош в любой теме.

import { useId } from 'react';
import type React from 'react';
import {
  BRAND_BARS,
  BRAND_GLOW_DEVIATION,
  BRAND_STROKE_WIDTH,
  BRAND_SQUIRCLE_PATH,
  BRAND_VIEWBOX,
} from './brandGeometry';

interface BrandMarkProps {
  className?: string;
  /** Размер в пикселях. По умолчанию — 34 (размер знака в шапке). */
  size?: number;
}

const BrandMark: React.FC<BrandMarkProps> = ({ className, size = 34 }) => {
  // id нужен, чтобы в градиент и фильтр не попасть, если знак отрисован дважды
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradientId = `fl-brand-bar-${uid}`;
  const glowId = `fl-brand-glow-${uid}`;

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox={BRAND_VIEWBOX}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="FretLab"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand-highlight)', stopOpacity: 0.55 }} />
          <stop offset="0.16" style={{ stopColor: 'var(--brand-bright)' }} />
          <stop offset="0.55" style={{ stopColor: 'var(--accent)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-deep)' }} />
        </linearGradient>
        <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={BRAND_GLOW_DEVIATION} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <path
        d={BRAND_SQUIRCLE_PATH}
        style={{ fill: 'none', stroke: 'var(--accent)', strokeOpacity: 0.55 }}
        strokeWidth={BRAND_STROKE_WIDTH}
        filter={`url(#${glowId})`}
      />

      {BRAND_BARS.map((bar, index) => (
        <rect
          key={index}
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
          rx={bar.rx}
          fill={`url(#${gradientId})`}
        />
      ))}
    </svg>
  );
};

export default BrandMark;
