import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthProvider';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Chat } from './pages/Chat';
import { ImageGen } from './pages/ImageGen';
import { VideoGen } from './pages/VideoGen';
import { MusicGen } from './pages/MusicGen';
import { VoiceLive } from './pages/VoiceLive';
import { SearchGrounding } from './pages/SearchGrounding';
import { MapsGrounding } from './pages/MapsGrounding';
import { Toaster } from './components/ui/sonner';








function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Navigate to="/chat" replace />} />
            <Route path="chat" element={<Chat />} />
            <Route path="image-gen" element={<ImageGen />} />
            <Route path="video-gen" element={<VideoGen />} />
            <Route path="music-gen" element={<MusicGen />} />
            <Route path="voice" element={<VoiceLive />} />
            <Route path="search" element={<SearchGrounding />} />
            <Route path="maps" element={<MapsGrounding />} />
          </Route>
        </Routes>
        <Toaster theme="dark" />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
