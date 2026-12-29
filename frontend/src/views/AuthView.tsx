import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ZIV_LOGO_URL } from '../data/seedData';

export function AuthView() {
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signIn(cleanEmail, password);
      } else {
        const res = await signUp(name.trim(), cleanEmail, password);
        if (res.needsConfirmation) {
          setInfo('Account created! Please check your email to confirm, then sign in.');
          setMode('signin');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-3xl bg-app-surface border border-app-border p-7 sm:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white border border-app-border p-1.5 flex items-center justify-center shadow-xs">
            <img
              src={ZIV_LOGO_URL}
              alt="Ziv Think"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-app-text">
              {mode === 'signin' ? 'Sign in to Ziv Think' : 'Create your Ziv Think account'}
            </h1>
            <p className="text-[13px] text-app-muted mt-1">
              Authorized users only · Bilingual EN &amp; தமிழ் AI workspace
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-app-secondary">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`h-9 rounded-lg text-[13px] font-semibold transition-colors ${
              mode === 'signin'
                ? 'bg-app-surface text-app-text shadow-xs'
                : 'text-app-muted hover:text-app-text'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`h-9 rounded-lg text-[13px] font-semibold transition-colors ${
              mode === 'signup'
                ? 'bg-app-surface text-app-text shadow-xs'
                : 'text-app-muted hover:text-app-text'
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {mode === 'signup' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-name" className="text-[12.5px] font-medium text-app-muted">
                Full name
              </label>
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-app-muted absolute left-3.5" />
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-app-border bg-app-bg text-[14px] text-app-text focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="auth-email" className="text-[12.5px] font-medium text-app-muted">
              Email address
            </label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-app-muted absolute left-3.5" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-app-border bg-app-bg text-[14px] text-app-text focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="auth-pass" className="text-[12.5px] font-medium text-app-muted">
              Password
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-app-muted absolute left-3.5" />
              <input
                id="auth-pass"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-app-border bg-app-bg text-[14px] text-app-text focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 text-app-muted hover:text-app-text"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-error-container/60 border border-error/30 px-3.5 py-2.5 text-[12.5px] text-error font-medium">
              {error}
            </div>
          )}

          {info && (
            <div className="rounded-xl bg-success-container/60 border border-success/30 px-3.5 py-2.5 text-[12.5px] text-on-success-container font-medium">
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-11 rounded-full bg-primary text-on-primary font-semibold text-[14px] hover:bg-primary-dark transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 mt-1"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{mode === 'signin' ? 'Sign in' : 'Create account'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
