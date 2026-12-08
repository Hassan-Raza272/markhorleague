import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  loginPlayerAccount,
  registerPlayerAccount,
} from '../../services/playerPortalService';
import type { LeagueSettings } from '../../types';

interface PlayerAuthCardProps {
  initialMode: 'register' | 'login';
  settings?: LeagueSettings;
}

function getAuthErrorMessage(e: unknown): string {
  const code =
    typeof e === 'object' && e !== null && 'code' in e
      ? String((e as { code: string }).code)
      : '';
  const message = e instanceof Error ? e.message : 'Authentication failed.';

  if (
    code === 'auth/email-already-in-use' ||
    message.includes('email-already-in-use')
  ) {
    return 'This email already exists. Please sign in or use a different email.';
  }
  if (code === 'auth/invalid-email' || message.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password' || message.includes('weak-password')) {
    return 'Password must be at least 6 characters.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    message.includes('invalid-credential') ||
    message.includes('wrong-password') ||
    message.includes('user-not-found')
  ) {
    return 'Invalid email or password.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return message;
}

export function PlayerAuthCard({ initialMode, settings }: PlayerAuthCardProps) {
  const [mode, setMode] = useState<'register' | 'login'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const registrationClosed = settings?.registrationOpen === false;

  const switchMode = (nextMode: 'register' | 'login') => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (registrationClosed) {
        setError('Player registration for MCL 2026-27 is currently closed.');
        return;
      }
      if (!email.trim() || !password || !confirmPassword) {
        setError('Please fill in all fields.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setLoading(true);
      try {
        await registerPlayerAccount(email, password);
        toast.success('Account created! Complete your registration below.');
      } catch (err) {
        setError(getAuthErrorMessage(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      await loginPlayerAccount(email, password);
      toast.success('Signed in');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-4">
      {registrationClosed && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-4 flex items-start gap-3">
          <AlertCircle size={20} className="text-red-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-red-200">
              Player registration for MCL 2026-27 is currently closed.
            </p>
            <p className="text-red-200/80 mt-1">
              Already registered? Switch to Sign In to check your status or upload your fee receipt.
            </p>
          </div>
        </div>
      )}

      <div className="admin-panel p-6 sm:p-8 shadow-2xl">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-mcl-forest-900 border border-mcl-forest-600 mb-6">
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition ${
              mode === 'register'
                ? 'bg-mcl-lime-500 text-mcl-forest-950 shadow'
                : 'text-mcl-silver-400 hover:text-white'
            }`}>
            <UserPlus size={16} />
            New Player
          </button>
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-bold transition ${
              mode === 'login'
                ? 'bg-mcl-lime-500 text-mcl-forest-950 shadow'
                : 'text-mcl-silver-400 hover:text-white'
            }`}>
            <LogIn size={16} />
            Sign In
          </button>
        </div>

        <h2 className="text-2xl font-extrabold text-white">
          {mode === 'register' ? 'Join MCL 2026-27' : 'Welcome Back'}
        </h2>
        <p className="text-sm text-mcl-silver-400 mt-1 mb-6 leading-relaxed">
          {mode === 'register'
            ? 'Create your player account first, then complete the 4-step registration form. You can also sign in with the same account on the mobile app.'
            : 'Sign in with your player account (web or mobile app) to continue registration, view your status, or upload your fee receipt.'}
        </p>

        {settings?.registrationDeadline && mode === 'register' && !registrationClosed && (
          <div className="mb-5 rounded-xl bg-mcl-gold-500/10 border border-mcl-gold-500/30 px-4 py-2.5 text-xs text-mcl-gold-400 font-semibold">
            Registration deadline: {settings.registrationDeadline}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="admin-label">Email *</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="player@example.com"
              autoComplete="email"
              required
              className="admin-input"
            />
          </div>

          <div>
            <label className="admin-label">Password *</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                required
                className="admin-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-mcl-lime-500 hover:text-mcl-lime-400">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="admin-label">Confirm Password *</label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  required
                  className="admin-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-mcl-lime-500 hover:text-mcl-lime-400">
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || (mode === 'register' && registrationClosed)}
            className="w-full py-3.5 bg-mcl-lime-500 hover:bg-mcl-lime-400 text-mcl-forest-950 font-extrabold rounded-xl transition disabled:opacity-50 shadow-lg shadow-mcl-lime-500/20">
            {loading
              ? mode === 'register'
                ? 'Creating Account...'
                : 'Signing In...'
              : mode === 'register'
                ? 'Create Account & Continue'
                : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
