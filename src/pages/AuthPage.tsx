import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Primitives';
import type { UserRole } from '@/types/domain';

export const AuthPage: React.FC = () => {
  const { supabaseConfigured, signInSupabase, signUpSupabase } = useAppData();
  const navigate = useNavigate();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('bowler');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSupabaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      if (isSignUp) {
        const err = await signUpSupabase(email, password, fullName, role);
        if (err) setError(err);
        else {
          setInfo('Account created! If email confirmation is enabled, check your inbox, or sign in.');
          setIsSignUp(false);
        }
      } else {
        const err = await signInSupabase(email, password);
        if (err) setError(err);
        else navigate('/');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6 animate-ios-in">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-md">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#1D1D1F]">CreaseGuard</h1>
          <p className="text-sm text-[#6E6E73]">
            Protect Every Spell, Preserve Every Fast Bowler
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{isSignUp ? 'Create Your Account' : 'Sign In to CreaseGuard'}</CardTitle>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSupabaseSubmit} className="space-y-4">
              {!supabaseConfigured && (
                <div className="rounded-xl border border-[#FF9500]/30 bg-[#FF9500]/10 p-3 text-xs text-[#B25E00]">
                  Supabase credentials are not configured in <code>.env</code>. Set{' '}
                  <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.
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
                      placeholder="e.g. Kavindu Perera"
                      className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#16A34A] focus:outline-none"
                    >
                      <option value="bowler">Bowler</option>
                      <option value="parent">Parent / Guardian</option>
                      <option value="coach">Coach</option>
                    </select>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">
                      Coaches require player/parent QR approval or organisation invitation to view
                      records.
                    </p>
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
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#16A34A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#16A34A] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp((v) => !v);
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-xs font-semibold text-[#16A34A] hover:underline"
                >
                  {isSignUp ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
                </button>
                <Button type="submit" disabled={!supabaseConfigured || submitting}>
                  {submitting ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
