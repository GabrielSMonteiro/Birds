import { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { HomePage } from './pages/HomePage';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { AmbientBirdsLayer } from './components/ui/AmbientBirdsLayer';
import { SpecialRoundAtmosphere } from './components/game/SpecialRoundAtmosphere';
import { TactileCard } from './components/ui/TactileCard';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { useThemePalette } from './hooks/useThemePalette';
import type { RoundModifier } from './types/game';

const RoomPage = lazy(() =>
  import('./pages/RoomPage').then((m) => ({ default: m.RoomPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4">
      <TactileCard className="p-6 max-w-xs w-full flex flex-col items-center gap-3 text-center">
        <Loader2 size={26} className="animate-spin text-nest" />
        <p className="font-display font-bold text-sm text-ink">
          Preparando o galho...
        </p>
      </TactileCard>
    </div>
  );
}

export default function App() {
  useThemePalette();
  const [activeModifier, setActiveModifier] = useState<RoundModifier>('normal');

  return (
    <div className="relative min-h-[100dvh] overflow-x-clip">
      <AmbientBirdsLayer modifier={activeModifier} />
      <SpecialRoundAtmosphere modifier={activeModifier} />
      <OfflineBanner />
      <div className="relative z-10 min-h-[100dvh]">
        <AppErrorBoundary>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route
                  path="/sala/:code"
                  element={<RoomPage onActiveModifierChange={setActiveModifier} />}
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AppErrorBoundary>
      </div>
    </div>
  );
}
