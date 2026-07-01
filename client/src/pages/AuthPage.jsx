import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.username, form.password);
      } else {
        await register(form.username, form.email, form.password);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-10 text-center">
          <div className="inline-flex items-center gap-2 mb-3">
            <span className="w-2.5 h-2.5 rounded-full bg-signal animate-pulse_dot" />
            <span className="font-mono text-xs tracking-[0.2em] uppercase text-inkmuted">Live channel</span>
          </div>
          <h1 className="font-display text-5xl text-ink tracking-tight">Wire</h1>
          <p className="text-inkmuted mt-2 text-sm">A quieter place for real-time conversation.</p>
        </div>

        <div className="bg-bubble border border-rule rounded-xl p-7 shadow-soft">
          <div className="flex gap-1 mb-6 bg-paper rounded-lg p-1 border border-rule">
            <button
              onClick={() => setMode('login')}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${mode === 'login' ? 'bg-ink text-paper' : 'text-inkmuted hover:text-ink'}`}
            >
              Sign in
            </button>
            <button
              onClick={() => setMode('register')}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${mode === 'register' ? 'bg-ink text-paper' : 'text-inkmuted hover:text-ink'}`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wide text-inkmuted mb-1.5">Username</label>
              <input
                required
                value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-lg border border-rule bg-paper text-ink placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/40 focus:border-signal"
                placeholder="alice"
                autoComplete="username"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-mono uppercase tracking-wide text-inkmuted mb-1.5">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-lg border border-rule bg-paper text-ink placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/40 focus:border-signal"
                  placeholder="alice@example.com"
                  autoComplete="email"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-mono uppercase tracking-wide text-inkmuted mb-1.5">Password</label>
              <input
                required
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-lg border border-rule bg-paper text-ink placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/40 focus:border-signal"
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
              />
            </div>

            {error && (
              <p className="text-sm text-signal bg-signal/8 border border-signal/20 rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-ink text-paper rounded-lg py-2.5 font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
            >
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-inkmuted mt-6 font-mono">
          {mode === 'login' ? "New here?" : 'Already have an account?'}{' '}
          <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="text-signal hover:underline">
            {mode === 'login' ? 'Create one' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}
