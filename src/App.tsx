import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { DevPreviewPage } from './pages/DevPreviewPage';
import { OfflineBanner } from './components/ui/OfflineBanner';

export default function App() {
  return (
    <div className="min-h-[100dvh] overflow-x-hidden">
      <OfflineBanner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/sala/:code" element={<RoomPage />} />
          {import.meta.env.DEV && <Route path="/dev" element={<DevPreviewPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}
