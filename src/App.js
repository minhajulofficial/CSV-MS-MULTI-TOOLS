import React from 'react';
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
                <Route path="/tools/upscaler"   element={<ComingSoon slug="upscaler" />} />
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
