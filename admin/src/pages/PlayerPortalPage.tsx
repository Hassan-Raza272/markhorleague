import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Shield, Users } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getLeagueSettings } from '../services/playerService';
import {
  getPlayerByUserId,
  getUserRole,
  signOutPlayerAccount,
} from '../services/playerPortalService';
import { PlayerAuthCard } from '../components/player/PlayerAuthCard';
import { PlayerRegistrationWizard } from '../components/player/PlayerRegistrationWizard';
import { PlayerDashboard } from '../components/player/PlayerDashboard';
import type { Player } from '../types';

interface PlayerPortalPageProps {
  initialAuthMode?: 'register' | 'login';
}

export function PlayerPortalPage({
  initialAuthMode = 'register',
}: PlayerPortalPageProps) {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [player, setPlayer] = useState<Player | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [playerLoading, setPlayerLoading] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: getLeagueSettings,
  });

  const loadPlayerData = useCallback(async () => {
    if (!user) {
      setPlayer(null);
      setRole(null);
      return;
    }
    setPlayerLoading(true);
    try {
      const [playerDoc, resolvedRole] = await Promise.all([
        getPlayerByUserId(user.uid),
        getUserRole(user.uid),
      ]);
      setPlayer(playerDoc);
      setRole(resolvedRole);
    } finally {
      setPlayerLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadPlayerData();
  }, [loadPlayerData]);

  const isSuperAdminAccount = isAdmin || role === 'SUPER_ADMIN';

  return (
    <div className="min-h-screen bg-gradient-to-b from-mcl-forest-950 via-mcl-forest-900 to-mcl-forest-800 flex flex-col">
      {/* Header */}
      <header className="border-b border-mcl-forest-600/80 bg-mcl-forest-950/70 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/mcl-logo.png"
              alt="MCL Logo"
              className="w-11 h-11 rounded-full object-cover border border-mcl-gold-500/70"
            />
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-white tracking-wider">
                {settings?.leagueName ?? 'MCL 2026-27'}
              </h1>
              <p className="text-xs font-bold uppercase tracking-wider text-mcl-lime-500">
                Markhor Cricket League · Player Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {settings?.publicPlayerListEnabled && (
              <Link
                to="/public"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-mcl-forest-800 border border-mcl-forest-600 text-xs font-bold text-mcl-silver-100 hover:border-mcl-lime-500/50 transition">
                <Users size={14} />
                Players List
              </Link>
            )}

            {user && (
              <button
                type="button"
                onClick={signOutPlayerAccount}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-mcl-forest-800 border border-mcl-forest-600 text-xs font-bold text-mcl-silver-100 hover:border-red-400/50 hover:text-red-300 transition">
                <LogOut size={14} />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-8 sm:py-10">
        {authLoading || (user && playerLoading && !player) ? (
          <div className="max-w-xl mx-auto space-y-4">
            <div className="h-16 admin-panel animate-pulse" />
            <div className="h-80 admin-panel animate-pulse" />
          </div>
        ) : !user ? (
          <PlayerAuthCard initialMode={initialAuthMode} settings={settings} />
        ) : isSuperAdminAccount ? (
          <div className="max-w-md mx-auto admin-panel p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-mcl-lime-500/15 border border-mcl-lime-500/40 text-mcl-lime-500 flex items-center justify-center mx-auto">
              <Shield size={30} />
            </div>
            <h2 className="text-xl font-extrabold text-white">
              Signed in as Super Admin
            </h2>
            <p className="text-sm text-mcl-silver-400">
              You are currently signed in with admin account{' '}
              <span className="text-white font-semibold">{user.email}</span>.
              Sign out to register a new player account, or return to the Super
              Admin dashboard.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                to="/"
                className="flex-1 py-3 px-4 rounded-xl bg-mcl-lime-500 hover:bg-mcl-lime-400 text-mcl-forest-950 font-extrabold text-sm transition">
                Admin Dashboard
              </Link>
              <button
                type="button"
                onClick={signOutPlayerAccount}
                className="flex-1 py-3 px-4 rounded-xl border border-mcl-forest-600 text-mcl-silver-100 font-bold text-sm hover:border-mcl-lime-500/50 transition">
                Sign Out
              </button>
            </div>
          </div>
        ) : player ? (
          <PlayerDashboard
            player={player}
            userId={user.uid}
            onRefresh={loadPlayerData}
          />
        ) : (
          <PlayerRegistrationWizard
            userId={user.uid}
            userEmail={user.email ?? ''}
            settings={settings}
            onSubmitted={created => setPlayer(created)}
          />
        )}
      </main>

      <footer className="text-center py-6 px-4 text-xs text-mcl-silver-400 border-t border-mcl-forest-600/40">
        © {new Date().getFullYear()} MCL 2026-27 Markhor Cricket League · Web
        &amp; Mobile Player Registration
      </footer>
    </div>
  );
}
