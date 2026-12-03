import type React from 'react';
import { MusicProvider } from './context/MusicContext';
import { LocaleProvider } from './context/LocaleContext';
import AppShell from './components/layout/AppShell';
import EasterEggOverlay from './components/EasterEggOverlay';

const App: React.FC = () => {
  return (
    <LocaleProvider>
      <MusicProvider>
        <AppShell />
        <EasterEggOverlay />
      </MusicProvider>
    </LocaleProvider>
  );
};

export default App;