import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { SettingsProvider } from './contexts/SettingsContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AdminRoute from './components/auth/AdminRoute';
import Dashboard from './pages/Dashboard';
import Landing from './pages/Landing';
import ApiSettings from './pages/ApiSettings';
import AdminPanel from './pages/AdminPanel';
import HistoryPage from './pages/HistoryPage';
import Pricing from './pages/Pricing';
import About from './pages/About';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import Contact from './pages/Contact';
import Credits from './pages/Credits';
import Events from './pages/Events';
import ComingSoon from './pages/ComingSoon';
import NotFound from './pages/NotFound';

// The upscaler bundles ~3-4 MB of TensorFlow.js + ESRGAN model loaders.
// Lazy-load it so users who never visit /tools/upscaler never download it.
const ToolUpscaler = React.lazy(() => import('./pages/ToolUpscaler'));

function ToolFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0a1a0f] text-gray-500 dark:text-gray-400 text-xs">
      Loading tool…
    </div>
  );
}

function App() {
  return (
    <Router>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SettingsProvider>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/welcome" element={<Landing />} />
                <Route path="/settings" element={<ApiSettings />} />
                <Route path="/admin" element={<AdminRoute><AdminPanel /></AdminRoute>} />
                <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
                <Route path="/credits" element={<ProtectedRoute><Credits /></ProtectedRoute>} />
                <Route path="/events" element={<Events />} />
                <Route path="/tools/bg-remover" element={<ComingSoon slug="bg-remover" />} />
                <Route
                  path="/tools/upscaler"
                  element={
                    <Suspense fallback={<ToolFallback />}>
                      <ToolUpscaler />
                    </Suspense>
                  }
                />
                <Route path="/tools/bento"      element={<ComingSoon slug="bento" />} />
                <Route path="/tools/palette"    element={<ComingSoon slug="palette" />} />
                <Route path="/tools/ascii"      element={<ComingSoon slug="ascii" />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/about" element={<About />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/login" element={<Navigate to="/" replace />} />
                <Route path="/signup" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </SettingsProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
