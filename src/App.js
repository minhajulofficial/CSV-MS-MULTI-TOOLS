import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { SettingsProvider, useSiteSettings } from './contexts/SettingsContext';
import { ToolNavProvider } from './contexts/ToolNavContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AdminRoute from './components/auth/AdminRoute';
import ToolGateGuard from './components/ToolGateGuard';
import GlobalScripts from './components/GlobalScripts';
import SiteFavicon from './components/SiteFavicon';
import PageLoader from './components/PageLoader';
import ErrorBoundary from './components/ErrorBoundary';
import PublicOnly from './components/PublicOnly';
import FloatingWidgets from './components/FloatingWidgets';
import Dashboard from './pages/Dashboard';
import Landing from './pages/Landing';
import Tools from './pages/Tools';
import ApiSettings from './pages/ApiSettings';
import HistoryPage from './pages/HistoryPage';
import Pricing from './pages/Pricing';
import About from './pages/About';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import Contact from './pages/Contact';
import Credits from './pages/Credits';
import DashboardSubscription from './pages/DashboardSubscription';
import Events from './pages/Events';
import Extensions from './pages/Extensions';
import ExtensionDetail from './pages/ExtensionDetail';
import Guide from './pages/Guide';
import UserReports from './pages/UserReports';
import NotFound from './pages/NotFound';
import PaymentSuccess from './pages/PaymentSuccess';
import Login from './pages/Login';
import Signup from './pages/Signup';

// Tools each bundle heavy AI / canvas dependencies (~3-40 MB). Lazy-load
// them so users who never visit a tool route never download it.
const ToolBgRemover  = React.lazy(() => import('./pages/ToolBgRemover'));
const ToolUpscaler   = React.lazy(() => import('./pages/ToolUpscaler'));
const ToolPalette    = React.lazy(() => import('./pages/ToolPalette'));
const ToolAscii      = React.lazy(() => import('./pages/ToolAscii'));
const ToolBento      = React.lazy(() => import('./pages/ToolBento'));
const ToolConverter  = React.lazy(() => import('./pages/ToolConverter'));
const ToolStockBuilder = React.lazy(() => import('./pages/ToolStockBuilder'));

const ToolPromptGenerator = React.lazy(() => import('./pages/ToolPromptGenerator'));
const ToolAutoEngine = React.lazy(() => import('./pages/ToolAutoEngine'));
const ToolUsefulLinks = React.lazy(() => import('./pages/ToolUsefulLinks'));
const ToolAiLabelRemover = React.lazy(() => import('./pages/ToolAiLabelRemover'));
const ToolDitherStudio = React.lazy(() => import('./pages/ToolDitherStudio'));
const ToolHalftoneStudio = React.lazy(() => import('./pages/ToolHalftoneStudio'));
const ToolFlowAiPro = React.lazy(() => import('./pages/ToolFlowAiPro'));
const ToolEpsToJpg = React.lazy(() => import('./pages/ToolEpsToJpg'));
const ToolSvgVectorizer = React.lazy(() => import('./pages/ToolSvgVectorizer'));
const ToolIconBuilder = React.lazy(() => import('./pages/ToolIconBuilder'));
const ToolVectorizerPro = React.lazy(() => import('./pages/ToolVectorizerPro'));
const ToolAdobeTracker = React.lazy(() => import('./pages/ToolAdobeTracker'));
const ToolKeywordTool = React.lazy(() => import('./pages/ToolKeywordTool'));
const ToolBackgroundMaker = React.lazy(() => import('./pages/ToolBackgroundMaker'));
const ToolKnitStudio = React.lazy(() => import('./pages/ToolKnitStudio'));
const ToolCreativeStudio = React.lazy(() => import('./pages/ToolCreativeStudio'));
const Tool3dStudio = React.lazy(() => import('./pages/Tool3dStudio'));
const ToolCartoonStory = React.lazy(() => import('./pages/ToolCartoonStory'));
const ToolVideoMaker = React.lazy(() => import('./pages/ToolVideoMaker'));
const ToolBusinessAdImage = React.lazy(() => import('./pages/ToolBusinessAdImage'));
const ToolAnimationStudio = React.lazy(() => import('./pages/ToolAnimationStudio'));
const ToolMapCreator = React.lazy(() => import('./pages/ToolMapCreator'));
const ToolVideoUpscaler = React.lazy(() => import('./pages/ToolVideoUpscaler'));
const ToolImageToPsd = React.lazy(() => import('./pages/ToolImageToPsd'));
const ToolPdfTools = React.lazy(() => import('./pages/ToolPdfTools'));
const FlowAiProDetail = React.lazy(() => import('./pages/FlowAiProDetail'));
const FlowAiProCheckout = React.lazy(() => import('./pages/FlowAiProCheckout'));

// Rarely-visited heavy pages stay out of the main bundle too — the
// admin panel (huge) and custom markdown pages (pull in `marked`).
const AdminPanel = React.lazy(() => import('./pages/AdminPanel'));
const CustomPage = React.lazy(() => import('./pages/CustomPage'));

function ToolFallback() {
  return <PageLoader />;
}

function AppRoutes() {
  const location = useLocation();
  const { settings } = useSiteSettings();
  const isToolPage = location.pathname.startsWith('/tools');
  const chatbotConfig = settings?.chatbot || {};

  return (
    <>
      <GlobalScripts />
      <SiteFavicon />
      {!isToolPage && <FloatingWidgets chatbotConfig={chatbotConfig} />}
      <ErrorBoundary fullPage>
      <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/tools/generator" element={<Dashboard />} />
                <Route path="/tools" element={<PublicOnly><Tools /></PublicOnly>} />
                <Route path="/welcome" element={<PublicOnly><Landing /></PublicOnly>} />
                <Route path="/api" element={<ProtectedRoute redirectTo="/login"><ApiSettings /></ProtectedRoute>} />
                <Route path="/settings" element={<Navigate to="/api" replace />} />
                <Route path="/admin" element={<AdminRoute><Suspense fallback={<PageLoader />}><AdminPanel /></Suspense></AdminRoute>} />
                <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
                <Route path="/credits" element={<ProtectedRoute><Credits /></ProtectedRoute>} />
                <Route path="/dashboard/subscription" element={<ProtectedRoute><DashboardSubscription /></ProtectedRoute>} />
                <Route path="/reports" element={<ProtectedRoute><UserReports /></ProtectedRoute>} />
                <Route path="/events" element={<Events />} />
                <Route path="/extensions" element={<Extensions />} />
                <Route path="/extensions/:id" element={<ExtensionDetail />} />
                <Route path="/guide" element={<Guide />} />
                {/* Upscaler — internal since 2026-11-24 (all-in-one round);
                    this route used to not exist, so the landing CTA 404'd. */}
                <Route
                  path="/tools/upscaler"
                  element={
                    <ToolGateGuard toolKey="upscaler">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolUpscaler />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/bg-remover"
                  element={
                    <ToolGateGuard toolKey="bgRemover">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolBgRemover />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/bento"
                  element={
                    <ToolGateGuard toolKey="bento">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolBento />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/palette"
                  element={
                    <ToolGateGuard toolKey="palette">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolPalette />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/ascii"
                  element={
                    <ToolGateGuard toolKey="ascii">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolAscii />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/converter"
                  element={
                    <ToolGateGuard toolKey="converter">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolConverter />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route path="/tools/vectorizer" element={<Navigate to="/tools" replace />} />
                <Route path="/tools/color-vectorizer" element={<Navigate to="/tools" replace />} />
                <Route
                  path="/tools/stock-builder"
                  element={
                    <ToolGateGuard toolKey="stockBuilder">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolStockBuilder />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/prompt-generator"
                  element={
                    <ToolGateGuard toolKey="promptGenerator">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolPromptGenerator />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/prompt-generator/auto"
                  element={
                    <ToolGateGuard toolKey="promptGenerator">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolAutoEngine />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route path="/tools/useful-links" element={<ToolUsefulLinks />} />
                <Route
                  path="/tools/ai-label-remover"
                  element={
                    <ToolGateGuard toolKey="aiLabelRemover">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolAiLabelRemover />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/dither-studio"
                  element={
                    <ToolGateGuard toolKey="ditherStudio">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolDitherStudio />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/halftone-studio"
                  element={
                    <ToolGateGuard toolKey="halftoneStudio">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolHalftoneStudio />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/flow-ai-pro"
                  element={
                    <ToolGateGuard toolKey="flowAiPro">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolFlowAiPro />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/flow-ai-pro/:type/:id"
                  element={
                    <Suspense fallback={<ToolFallback />}>
                      <FlowAiProDetail />
                    </Suspense>
                  }
                />
                <Route
                  path="/tools/flow-ai-pro/checkout/:type/:id"
                  element={
                    <Suspense fallback={<ToolFallback />}>
                      <FlowAiProCheckout />
                    </Suspense>
                  }
                />
                <Route
                  path="/tools/eps-to-jpg"
                  element={
                    <ToolGateGuard toolKey="epsToJpg">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolEpsToJpg />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/svg-vectorizer"
                  element={
                    <ToolGateGuard toolKey="svgVectorizer">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolSvgVectorizer />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/vectorizer-pro"
                  element={
                    <ToolGateGuard toolKey="vectorizerPro">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolVectorizerPro />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/icon-builder"
                  element={
                    <ToolGateGuard toolKey="iconBuilder">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolIconBuilder />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/adobe-tracker"
                  element={
                    <ToolGateGuard toolKey="adobeTracker">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolAdobeTracker />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/keyword-tool"
                  element={
                    <ToolGateGuard toolKey="keywordTool">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolKeywordTool />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/background-maker"
                  element={
                    <ToolGateGuard toolKey="backgroundMaker">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolBackgroundMaker />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/knit-studio"
                  element={
                    <ToolGateGuard toolKey="knitStudio">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolKnitStudio />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/creative-studio"
                  element={
                    <ToolGateGuard toolKey="creativeStudio">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolCreativeStudio />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/3d-studio"
                  element={
                    <ToolGateGuard toolKey="studio3d">
                      <Suspense fallback={<ToolFallback />}>
                        <Tool3dStudio />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/cartoon-story"
                  element={
                    <ToolGateGuard toolKey="cartoonStory">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolCartoonStory />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/video-maker"
                  element={
                    <ToolGateGuard toolKey="videoMaker">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolVideoMaker />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/business-ad-image"
                  element={
                    <ToolGateGuard toolKey="businessAdImage">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolBusinessAdImage />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/animation-studio"
                  element={
                    <ToolGateGuard toolKey="animationStudio">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolAnimationStudio />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/map-creator"
                  element={
                    <ToolGateGuard toolKey="mapCreator">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolMapCreator />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/video-upscaler"
                  element={
                    <ToolGateGuard toolKey="videoUpscaler">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolVideoUpscaler />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/image-to-psd"
                  element={
                    <ToolGateGuard toolKey="imageToPsd">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolImageToPsd />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route
                  path="/tools/pdf-tools"
                  element={
                    <ToolGateGuard toolKey="pdfTools">
                      <Suspense fallback={<ToolFallback />}>
                        <ToolPdfTools />
                      </Suspense>
                    </ToolGateGuard>
                  }
                />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/about" element={<About />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/p/:slug" element={<Suspense fallback={<PageLoader />}><CustomPage /></Suspense>} />
                <Route path="/payment/success" element={<PaymentSuccess />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </ErrorBoundary>
    </>
  );
}

function App() {
  return (
    <Router>
      <ToastProvider>
        <AuthProvider>
          <SettingsProvider>
            {/* ThemeProvider lives INSIDE SettingsProvider (redesign round 1):
                it reads settings.theme to apply the admin-chosen preset /
                custom colours. Moving it out would leave it on defaults. */}
            <ThemeProvider>
              <ToolNavProvider>
                <AppRoutes />
              </ToolNavProvider>
            </ThemeProvider>
          </SettingsProvider>
        </AuthProvider>
      </ToastProvider>
    </Router>
  );
}

export default App;

