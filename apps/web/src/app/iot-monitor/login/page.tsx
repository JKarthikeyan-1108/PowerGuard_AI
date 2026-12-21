'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { sanitizeRedirectPath } from '@/lib/supabase/config';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertTriangle, Loader2, LogIn, ShieldCheck, UserPlus, Zap } from 'lucide-react';
import { toast } from 'sonner';

export default function SupabaseIoTLoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [nextPath, setNextPath] = useState('/iot-monitor');
  const [callbackError, setCallbackError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(sanitizeRedirectPath(params.get('next'), '/iot-monitor'));
    const err = params.get('error');
    if (err === 'auth_callback_failed') {
      setCallbackError('OAuth or email verification could not be completed. Please try signing in again.');
    }
  }, []);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      toast.error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY first.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = `${window.location.origin}/supabase-auth/callback?next=${encodeURIComponent(nextPath)}`;
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: callbackUrl,
          },
        });
        if (error) throw error;
        if (data.session) {
          toast.success('Account created and signed in!');
          router.push(nextPath);
          router.refresh();
        } else {
          toast.success('Check your email to confirm your PowerGuard account.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success('Signed in to PowerGuard IoT Monitor.');
        router.push(nextPath);
        router.refresh();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Supabase authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleOAuth = async () => {
    if (!configured) {
      toast.error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY first.');
      return;
    }
    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/supabase-auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Google OAuth failed.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <Card className="w-full max-w-md border-slate-800 bg-slate-900 text-slate-100">
        <CardHeader className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold">
              <Zap className="h-5 w-5" />
              <span>PowerGuard IoT (Supabase)</span>
            </div>
            <Link href="/login" className="text-xs text-slate-400 hover:text-slate-200">
              Main App Login →
            </Link>
          </div>
          <CardTitle className="text-2xl">
            {mode === 'signin' ? 'Sign In to Device Monitor' : 'Create PowerGuard Account'}
          </CardTitle>
          <CardDescription className="text-slate-400">
            Authenticate with Supabase Auth to register ESP32 devices, copy device tokens, and watch live overload alerts.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {!configured && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                Missing <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> or{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
                <code className="font-mono">.env.local</code>.
              </div>
            </div>
          )}

          {callbackError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <div>{callbackError}</div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className={`py-2 text-sm font-medium rounded-md transition ${
                mode === 'signin'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`py-2 text-sm font-medium rounded-md transition ${
                mode === 'signup'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sb-email">Email</Label>
              <Input
                id="sb-email"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-slate-950 border-slate-700"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sb-password">Password</Label>
              <Input
                id="sb-password"
                type="password"
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-slate-950 border-slate-700"
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-500"
              disabled={submitting || !configured}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : mode === 'signin' ? (
                <LogIn className="h-4 w-4 mr-2" />
              ) : (
                <UserPlus className="h-4 w-4 mr-2" />
              )}
              {mode === 'signin' ? 'Sign In with Email' : 'Create Account'}
            </Button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-800" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-slate-900 px-2 text-slate-400">or continue with</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full border-slate-700 bg-slate-950 hover:bg-slate-800"
            onClick={handleGoogleOAuth}
            disabled={submitting || !configured}
          >
            <ShieldCheck className="h-4 w-4 mr-2 text-sky-400" />
            Continue with Google (Supabase OAuth)
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
