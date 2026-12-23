import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  Camera,
  ClipboardPlus,
  FileBarChart2,
  Globe,
  HeartPulse,
  LogOut,
  Menu,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { LANGUAGE_LABELS, t } from '@/i18n/translations';
import { cn } from '@/lib/utils';
import type { LanguageCode, UserRole } from '@/types/domain';
import { SyncNowButton } from '@/components/ui/Primitives';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    isOnline,
    language,
    setLanguage,
    currentUser,
    signOutSupabase,
    notifications,
    offlineQueue,
    isSyncing,
    syncOfflineQueue,
  } = useAppData();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const pendingSyncCount = offlineQueue.filter((i) => i.status !== 'synchronized').length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientProfileId === currentUser?.id && !n.readAt
  ).length;

  const navItems: NavItem[] = [
    {
      to: '/',
      label: t(language, 'navPassport'),
      shortLabel: 'Passport',
      icon: <UserCheck className="h-[18px] w-[18px]" />,
      roles: ['bowler', 'parent', 'coach', 'org_admin', 'platform_admin'],
    },
    {
      to: '/check-in',
      label: t(language, 'navCheckIn'),
      shortLabel: 'Check-In',
      icon: <HeartPulse className="h-[18px] w-[18px]" />,
      roles: ['bowler', 'parent', 'coach'],
    },
    {
      to: '/log-session',
      label: t(language, 'navLogSession'),
      shortLabel: 'Log',
      icon: <ClipboardPlus className="h-[18px] w-[18px]" />,
      roles: ['bowler', 'coach'],
    },
    {
      to: '/squad',
      label: t(language, 'navSquad'),
      shortLabel: 'Squad',
      icon: <Users className="h-[18px] w-[18px]" />,
      roles: ['coach', 'org_admin', 'platform_admin'],
    },
    {
      to: '/action-check',
      label: t(language, 'navActionCheck'),
      shortLabel: 'Action',
      icon: <Camera className="h-[18px] w-[18px]" />,
      roles: ['bowler', 'coach'],
    },
    {
      to: '/reports',
      label: t(language, 'navReports'),
      shortLabel: 'Reports',
      icon: <FileBarChart2 className="h-[18px] w-[18px]" />,
      roles: ['bowler', 'parent', 'coach', 'org_admin', 'platform_admin'],
    },
    {
      to: '/org-admin',
      label: t(language, 'navOrgAdmin'),
      shortLabel: 'Org',
      icon: <Building2 className="h-[18px] w-[18px]" />,
      roles: ['org_admin', 'platform_admin'],
    },
    {
      to: '/platform-admin',
      label: t(language, 'navPlatformAdmin'),
      shortLabel: 'Admin',
      icon: <ShieldAlert className="h-[18px] w-[18px]" />,
      roles: ['platform_admin'],
    },
  ];

  const visibleNav = navItems.filter((item) =>
    currentUser ? item.roles.includes(currentUser.role) : false
  );

  const bottomTabs = visibleNav.slice(0, 5);

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOutSupabase();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] lg:flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-white/95 backdrop-blur-xl border-r border-black/[0.08]">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-black/[0.06]">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-sm">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-tight text-[#1D1D1F]">CreaseGuard</div>
            <div className="text-[11px] font-medium text-[#6E6E73]">Bowling Passport</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-all duration-150 active:scale-[0.98]',
                  isActive
                    ? 'bg-[#16A34A] text-white shadow-sm'
                    : 'text-[#1D1D1F]/80 hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'
                )
              }
            >
              {item.icon}
              <span>{item.label}</span>
              {item.to === '/reports' && unreadNotifications > 0 && (
                <span className="ml-auto rounded-full bg-[#FF3B30] px-2 py-0.5 text-[10px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-black/[0.06] p-4 flex items-center justify-between bg-white">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[#1D1D1F]">
              {currentUser?.fullName ?? 'Guest'}
            </div>
            <div className="text-xs capitalize text-[#6E6E73]">
              {currentUser?.role.replace('_', ' ')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="rounded-xl p-2 text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F] active:scale-95"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Left-Side Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl border-r border-black/[0.08] h-full animate-ios-in">
            <div className="flex items-center justify-between px-4 py-4 border-b border-black/[0.06]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#1D1D1F]">CreaseGuard</div>
                  <div className="text-[11px] text-[#6E6E73]">Bowling Passport</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full p-2 text-[#6E6E73] hover:bg-[#F5F5F7]"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
              {visibleNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-all active:scale-[0.98]',
                      isActive ? 'bg-[#16A34A] text-white' : 'text-[#1D1D1F] hover:bg-[#F5F5F7]'
                    )
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.to === '/reports' && unreadNotifications > 0 && (
                    <span className="ml-auto rounded-full bg-[#FF3B30] px-2 py-0.5 text-[10px] font-bold text-white">
                      {unreadNotifications}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>

            <div className="border-t border-black/[0.06] p-4 space-y-3 bg-[#F5F5F7]/60">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[#1D1D1F]">
                  {currentUser?.fullName ?? 'Guest'}
                </div>
                <div className="text-xs capitalize text-[#6E6E73]">
                  {currentUser?.role.replace('_', ' ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#FF3B30]/20 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#FF3B30] active:scale-[0.98]"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-68 flex flex-col min-h-screen min-w-0">
        {/* Apple Frosted White Header */}
        <header className="sticky top-0 z-30 border-b border-black/[0.07] bg-white/85 backdrop-blur-xl supports-[backdrop-filter]:bg-white/75">
          {!isOnline && (
            <div className="bg-[#FF9500] px-4 py-1.5 text-center text-xs font-semibold text-white flex items-center justify-center gap-2">
              <WifiOff className="h-3.5 w-3.5" />
              {t(language, 'offlineBanner')}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-xl p-2 text-[#1D1D1F] hover:bg-[#F5F5F7] active:scale-95 lg:hidden shrink-0"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 lg:hidden min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white">
                  <Activity className="h-4 w-4" />
                </div>
                <span className="truncate font-bold tracking-tight text-[#1D1D1F] text-sm">
                  CreaseGuard
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold',
                    isOnline
                      ? 'bg-[#34C759]/12 text-[#1B7A34]'
                      : 'bg-[#FF9500]/15 text-[#B25E00]'
                  )}
                >
                  {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <SyncNowButton
                pendingCount={pendingSyncCount}
                isSyncing={isSyncing}
                isOnline={isOnline}
                onSync={() => void syncOfflineQueue()}
              />

              <div className="flex items-center gap-1 rounded-full border border-black/10 bg-white px-2 py-1.5">
                <Globe className="h-3.5 w-3.5 text-[#6E6E73]" />
                <select
                  aria-label="Language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="bg-transparent text-[11px] sm:text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                >
                  {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => navigate('/reports')}
                className="relative rounded-full p-2 text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] active:scale-95"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#FF3B30] ring-2 ring-white" />
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="animate-ios-in flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 max-w-7xl w-full mx-auto pb-28 lg:pb-10">
          {children}
        </main>

        {/* Native iOS White Mode Bottom Tab Bar */}
        <nav
          aria-label="Mobile Bottom Navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-black/[0.08] bg-white/90 backdrop-blur-xl supports-[backdrop-filter]:bg-white/80 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
            {bottomTabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-transform active:scale-90',
                    isActive ? 'text-[#16A34A]' : 'text-[#8E8E93]'
                  )
                }
              >
                <div className="relative">
                  {tab.icon}
                  {tab.to === '/reports' && unreadNotifications > 0 && (
                    <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[#FF3B30] ring-2 ring-white" />
                  )}
                </div>
                <span className="truncate max-w-[60px]">{tab.shortLabel}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
};
