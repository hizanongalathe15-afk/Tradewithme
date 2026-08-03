import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/AuthContext';
import { ThemeProvider } from './lib/ThemeContext';
import { NotificationProvider } from './lib/NotificationContext';
import { CurrencyProvider } from './lib/CurrencyContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import AuthPage from './components/AuthPage';
import Dashboard from './pages/Dashboard';
import DashboardDetail from './pages/DashboardDetail';
import Activity from './pages/Activity';
import Connections from './pages/Connections';
import Analytics from './pages/Analytics';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';
import SystemStatus from './pages/SystemStatus';
import LandingPage from './pages/LandingPage';
import Contact from './pages/Contact';
import Help from './pages/Help';
import PublicShare from './pages/PublicShare';
import QrApprovePage from './pages/QrAuth';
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

const hidePreloader = () => {
  const loader = document.getElementById('tl-loader');
  if (!loader) return;
  loader.classList.add('tl-hidden');
  setTimeout(() => loader.remove(), 400);
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <CurrencyProvider>
            <NotificationProvider>
              <FaviconBadge />
              <Routes>
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/signup" element={<AuthPage mode="signup" />} />
                <Route path="/reset-password" element={<AuthPage mode="reset" />} />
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
            </NotificationProvider>
          </CurrencyProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);

hidePreloader();
