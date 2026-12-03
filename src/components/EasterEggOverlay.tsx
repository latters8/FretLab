import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { EasterEggDisplay } from '../utils/easterEggs';

const EASTER_EGG_EVENT = 'fretlab:easter-egg';

const EasterEggOverlay: React.FC = () => {
  const [display, setDisplay] = useState<EasterEggDisplay | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleEasterEgg = (event: Event) => {
      const request = (event as CustomEvent<EasterEggDisplay>).detail;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      setDisplay(request);
      timerRef.current = window.setTimeout(() => {
        setDisplay(null);
        timerRef.current = null;
      }, request.durationMs);
    };

    window.addEventListener(EASTER_EGG_EVENT, handleEasterEgg);
    return () => {
      window.removeEventListener(EASTER_EGG_EVENT, handleEasterEgg);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!display) return null;

  if (display.placement === 'top-right') {
    return (
      <div
        role="img"
        aria-label={display.label}
        style={{
          position: 'fixed',
          top: 'calc(env(safe-area-inset-top) + 12px)',
          right: 12,
          zIndex: 1100,
          width: 'min(120px, 30vw)',
          pointerEvents: 'none',
        }}
      >
        <img
          src={display.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => console.error(`Failed to load easter egg image: ${display.imageUrl}`)}
          style={{ display: 'block', width: '100%', height: 'auto', objectFit: 'contain' }}
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={display.label}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        background: 'rgba(0, 0, 0, 0.94)',
        pointerEvents: 'none',
      }}
    >
      <img
        src={display.imageUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => console.error(`Failed to load easter egg image: ${display.imageUrl}`)}
        style={{
          width: '100%',
          height: 'auto',
          maxWidth: 1071,
          maxHeight: 'calc(100vh - 32px)',
          objectFit: 'contain',
          borderRadius: 24,
        }}
      />
    </div>
  );
};

export default EasterEggOverlay;
