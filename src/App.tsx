import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Shield, ShieldAlert } from 'lucide-react';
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
import type { UserRole } from '@/types/domain';

export const RoleGuard: React.FC<{
  allowedRoles: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { currentUser } = useAppData();
  if (!currentUser || !allowedRoles.includes(currentUser.role)) {
    return (
      <div className="mx-auto max-w-md py-12 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF3B30]/10 text-[#FF3B30]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-[#1D1D1F]">Access Restricted</h2>
        <p className="text-sm text-[#6E6E73]">
          Your role ({currentUser?.role.replace('_', ' ') ?? 'guest'}) does not have permission to
          view this section.
        </p>
        <Link
          to="/"
          className="inline-block rounded-xl bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white"
        >
          Return to Passport
        </Link>
      </div>
    );
  }
  return <>{children}</>;
};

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
        <Route path="/passport/:playerId" element={<PassportPage />} />
        <Route
          path="/check-in"
          element={
            <RoleGuard allowedRoles={['bowler', 'parent', 'coach']}>
              <CheckInPage />
            </RoleGuard>
          }
        />
        <Route
          path="/log-session"
          element={
            <RoleGuard allowedRoles={['bowler', 'coach']}>
              <LogSessionPage />
            </RoleGuard>
          }
        />
        <Route
          path="/squad"
          element={
            <RoleGuard allowedRoles={['coach', 'org_admin', 'platform_admin']}>
              <SquadDashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/action-check"
          element={
            <RoleGuard allowedRoles={['bowler', 'coach']}>
              <ActionCheckPage />
            </RoleGuard>
          }
        />
        <Route path="/reports" element={<ReportsPage />} />
        <Route
          path="/org-admin"
          element={
            <RoleGuard allowedRoles={['org_admin', 'platform_admin']}>
              <OrgAdminPage />
            </RoleGuard>
          }
        />
        <Route
          path="/platform-admin"
          element={
            <RoleGuard allowedRoles={['platform_admin']}>
              <PlatformAdminPage />
            </RoleGuard>
          }
        />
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
