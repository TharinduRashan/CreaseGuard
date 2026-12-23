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
    bowler: <UserCheck className="h-4 w-4 text-cyan-600" />,
    parent: <HeartHandshake className="h-4 w-4 text-emerald-600" />,
    coach: <Users className="h-4 w-4 text-indigo-600" />,
    org_admin: <Building2 className="h-4 w-4 text-amber-600" />,
    platform_admin: <ShieldAlert className="h-4 w-4 text-rose-600" />,
  };

  return (
    <div className="min-h-screen bg-[#0B132B] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-3xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-400">
            <Shield className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">CreaseGuard</h1>
          <p className="text-sm text-cyan-200">
            Protect Every Spell, Preserve Every Fast Bowler
          </p>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>Sign In or Launch Competition Demo</CardTitle>
            <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('demo')}
                className={`rounded-md px-3 py-1.5 ${
                  tab === 'demo' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Demo Mode
              </button>
              <button
                type="button"
                onClick={() => setTab('supabase')}
                className={`rounded-md px-3 py-1.5 ${
                  tab === 'supabase' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Supabase Auth
              </button>
            </div>
          </CardHeader>

          <CardContent>
            {tab === 'demo' ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-600">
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
                      className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-cyan-500 hover:bg-cyan-50/40 transition-colors"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                        {roleIcons[p.role]}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {p.fullName}
                        </div>
                        <div className="text-xs capitalize text-slate-500">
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
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Supabase credentials are not configured in <code>.env</code>. Set{' '}
                    <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to
                    connect to a live Supabase project, or use Demo Mode.
                  </div>
                )}
                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {error}
                  </div>
                )}
                {info && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                    {info}
                  </div>
                )}
                {isSignUp && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setIsSignUp((v) => !v)}
                    className="text-xs font-medium text-cyan-700 hover:underline"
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
