import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Shield } from 'lucide-react';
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
  const { currentUser, isLoadingWorkspace } = useAppData();

  if (isLoadingWorkspace) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex flex-col items-center justify-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-md animate-pulse">
          <Shield className="h-7 w-7" />
        </div>
        <p className="text-sm font-medium text-[#6E6E73]">Loading CreaseGuard...</p>
      </div>
    );
  }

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
        <Route path="/auth" element={<Navigate to="/" replace />} />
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
