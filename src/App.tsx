import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { HomePage } from './pages/HomePage';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { AmbientBirdsLayer } from './components/ui/AmbientBirdsLayer';
import { TactileCard } from './components/ui/TactileCard';
import { useThemePalette } from './hooks/useThemePalette';

const RoomPage = lazy(() =>
  import('./pages/RoomPage').then((m) => ({ default: m.RoomPage }))
);
const TvRoomPage = lazy(() =>
  import('./pages/TvRoomPage').then((m) => ({ default: m.TvRoomPage }))
);
const DevPreviewPage = lazy(() =>
  import('./pages/DevPreviewPage').then((m) => ({ default: m.DevPreviewPage }))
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

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden">
      <AmbientBirdsLayer />
      <OfflineBanner />
      <div className="relative z-10 min-h-[100dvh]">
        <BrowserRouter>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/sala/:code" element={<RoomPage />} />
              <Route path="/telao/:code" element={<TvRoomPage />} />
              {import.meta.env.DEV && <Route path="/dev" element={<DevPreviewPage />} />}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </div>
    </div>
  );
}
