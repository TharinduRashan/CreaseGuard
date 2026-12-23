import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppDataProvider, useAppData } from '@/context/AppDataContext';
import { AppShell } from '@/components/layout/AppShell';
import { AuthPage } from '@/pages/AuthPage';
import { PassportPage } from '@/pages/PassportPage';
import { CheckInPage } from '@/pages/CheckInPage';
import { LogSessionPage } from '@/pages/LogSessionPage';
import { SquadDashboardPage } from '@/pages/SquadDashboardPage';
import { ActionCheckPage } from '@/pages/ActionCheckPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { OrgAdminPage, PlatformAdminPage } from '@/pages/AdminPages';

const ProtectedRoutes: React.FC = () => {
  const { currentUser } = useAppData();

  if (!currentUser) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<PassportPage />} />
        <Route path="/check-in" element={<CheckInPage />} />
        <Route path="/log-session" element={<LogSessionPage />} />
        <Route path="/squad" element={<SquadDashboardPage />} />
        <Route path="/action-check" element={<ActionCheckPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/org-admin" element={<OrgAdminPage />} />
        <Route path="/platform-admin" element={<PlatformAdminPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AppDataProvider>
        <ProtectedRoutes />
      </AppDataProvider>
    </BrowserRouter>
  );
}

export default App;
