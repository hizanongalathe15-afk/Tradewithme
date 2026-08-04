import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/AuthContext';
import { ThemeProvider } from './lib/ThemeContext';
import { NotificationProvider } from './lib/NotificationContext';
import { CurrencyProvider } from './lib/CurrencyContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import AuthPage from './components/AuthPage';
import FaviconBadge from './components/FaviconBadge';
import {
  FeaturesPage,
  HowItWorksPage,
  PricingPage,
  ChangelogPage,
  DownloadsPage,
  AboutPage,
  CustomersPage,
  CareersPage,
  StatusPage,
  SecurityPage,
  ApiDocsPage,
  ReleaseNotesPage,
  FaqPage,
  PrivacyPage,
  TermsPage,
  CookiesPage,
  DataProcessingPage,
} from './pages/ContentPages';
import './index.css';

// Lazy-load pages to drastically reduce the initial bundle size and speed up load.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DashboardDetail = lazy(() => import('./pages/DashboardDetail'));
const Activity = lazy(() => import('./pages/Activity'));
const Connections = lazy(() => import('./pages/Connections'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Settings = lazy(() => import('./pages/Settings'));
const SystemStatus = lazy(() => import('./pages/SystemStatus'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const Contact = lazy(() => import('./pages/Contact'));
const Help = lazy(() => import('./pages/Help'));
const PublicShare = lazy(() => import('./pages/PublicShare'));
const QrApprovePage = lazy(() => import('./pages/QrAuth'));

const hidePreloader = () => {
  const loader = document.getElementById('tl-loader');
  if (!loader) return;
  loader.classList.add('tl-hidden');
  setTimeout(() => loader.remove(), 400);
};

function PageLoader() {
  return (
    <div className="grid min-h-[60vh] place-items-center font-mono text-[color:var(--muted-foreground)]">
      Loading…
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <CurrencyProvider>
            <NotificationProvider>
              <FaviconBadge />
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<AuthPage mode="login" />} />
                  <Route path="/signup" element={<AuthPage mode="signup" />} />
                  <Route path="/reset-password" element={<AuthPage mode="reset" />} />
                  <Route path="/reset" element={<Navigate to="/reset-password" replace />} />
                  <Route path="/auth/update-password" element={<AuthPage mode="update-password" />} />
                  <Route path="/auth/qr/:challengeId" element={<QrApprovePage />} />
                  <Route path="/contact" element={<Contact />} />
                  <Route path="/help" element={<Help />} />
                  <Route path="/share/:token" element={<PublicShare />} />
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/features" element={<FeaturesPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/changelog" element={<ChangelogPage />} />
                  <Route path="/downloads" element={<DownloadsPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/customers" element={<CustomersPage />} />
                  <Route path="/careers" element={<CareersPage />} />
                  <Route path="/status" element={<StatusPage />} />
                  <Route path="/security" element={<SecurityPage />} />
                  <Route path="/api-docs" element={<ApiDocsPage />} />
                  <Route path="/release-notes" element={<ReleaseNotesPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/cookies" element={<CookiesPage />} />
                  <Route path="/data-processing" element={<DataProcessingPage />} />
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Dashboard />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/dashboard/:view"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <DashboardDetail />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/activity"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Activity />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/connections"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Connections />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/analytics"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Analytics />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/notifications"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Notifications />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Settings />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/system-status"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <SystemStatus />
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </NotificationProvider>
          </CurrencyProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);

hidePreloader();