import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { TvRoomPage } from './pages/TvRoomPage';
import { DevPreviewPage } from './pages/DevPreviewPage';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { AmbientBirdsLayer } from './components/ui/AmbientBirdsLayer';
import { useThemePalette } from './hooks/useThemePalette';

export default function App() {
  useThemePalette();

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden">
      <AmbientBirdsLayer />
      <OfflineBanner />
      <div className="relative z-10 min-h-[100dvh]">
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/sala/:code" element={<RoomPage />} />
            <Route path="/telao/:code" element={<TvRoomPage />} />
            {import.meta.env.DEV && <Route path="/dev" element={<DevPreviewPage />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </div>
    </div>
  );
}
