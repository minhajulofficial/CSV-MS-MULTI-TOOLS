import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import Dashboard from './pages/Dashboard';
import ApiSettings from './pages/ApiSettings';
import AdminPanel from './pages/AdminPanel';
import HistoryPage from './pages/HistoryPage';

function App() {
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/settings" element={<ApiSettings />} />
            <Route path="/admin" element={<AdminPanel />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
