import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, UserCheck, Users, HeartHandshake, Building2, ShieldAlert } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Primitives';
import type { UserRole } from '@/types/domain';

export const AuthPage: React.FC = () => {
  const {
    supabaseConfigured,
    allProfiles,
    switchDemoUser,
    signInSupabase,
    signUpSupabase,
  } = useAppData();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'demo' | 'supabase'>('demo');
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('bowler');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleDemoSelect = (profileId: string) => {
    switchDemoUser(profileId);
    navigate('/');
  };

  const handleSupabaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (isSignUp) {
      const err = await signUpSupabase(email, password, fullName, role);
      if (err) setError(err);
      else setInfo('Account created! Please verify your email or sign in.');
    } else {
      const err = await signInSupabase(email, password);
      if (err) setError(err);
      else navigate('/');
    }
  };

  const roleIcons: Record<UserRole, React.ReactNode> = {
    bowler: <UserCheck className="h-4 w-4 text-[#007AFF]" />,
    parent: <HeartHandshake className="h-4 w-4 text-[#34C759]" />,
    coach: <Users className="h-4 w-4 text-[#5856D6]" />,
    org_admin: <Building2 className="h-4 w-4 text-[#FF9500]" />,
    platform_admin: <ShieldAlert className="h-4 w-4 text-[#FF3B30]" />,
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-3xl space-y-6 animate-ios-in">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#007AFF] text-white shadow-md">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#1D1D1F]">CreaseGuard</h1>
          <p className="text-sm text-[#6E6E73]">
            Protect Every Spell, Preserve Every Fast Bowler
          </p>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>Sign In or Launch Competition Demo</CardTitle>
            <div className="flex rounded-xl bg-[#F5F5F7] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('demo')}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  tab === 'demo' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                Demo Mode
              </button>
              <button
                type="button"
                onClick={() => setTab('supabase')}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  tab === 'supabase' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                Supabase Auth
              </button>
            </div>
          </CardHeader>

          <CardContent>
            {tab === 'demo' ? (
              <div className="space-y-4">
                <p className="text-xs text-[#6E6E73]">
                  Select a demonstration account below. Demo data is strictly isolated from live
                  Supabase records and demonstrates cross-organisation workload tracking, U18
                  parental co-approval, and safety alerts.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {allProfiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleDemoSelect(p.id)}
                      className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/60 p-3.5 text-left transition-all active:scale-[0.98] hover:border-[#007AFF]/40 hover:bg-[#007AFF]/[0.04]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-2xs">
                        {roleIcons[p.role]}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#1D1D1F]">
                          {p.fullName}
                        </div>
                        <div className="text-xs capitalize text-[#6E6E73]">
                          {p.role.replace('_', ' ')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSupabaseSubmit} className="space-y-4 max-w-md mx-auto">
                {!supabaseConfigured && (
                  <div className="rounded-xl border border-[#FF9500]/30 bg-[#FF9500]/10 p-3 text-xs text-[#B25E00]">
                    Supabase credentials are not configured in <code>.env</code>. Set{' '}
                    <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to
                    connect to a live Supabase project, or use Demo Mode.
                  </div>
                )}
                {error && (
                  <div className="rounded-xl border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-xs text-[#C92117]">
                    {error}
                  </div>
                )}
                {info && (
                  <div className="rounded-xl border border-[#34C759]/30 bg-[#34C759]/10 p-3 text-xs text-[#1B7A34]">
                    {info}
                  </div>
                )}
                {isSignUp && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#007AFF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">Role</label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#007AFF] focus:outline-none"
                      >
                        <option value="bowler">Bowler</option>
                        <option value="parent">Parent / Guardian</option>
                        <option value="coach">Coach</option>
                        <option value="org_admin">Organisation Administrator</option>
                      </select>
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#007AFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#007AFF] focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setIsSignUp((v) => !v)}
                    className="text-xs font-semibold text-[#007AFF] hover:underline"
                  >
                    {isSignUp ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
                  </button>
                  <Button type="submit" disabled={!supabaseConfigured}>
                    {isSignUp ? 'Create Account' : 'Sign In'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
