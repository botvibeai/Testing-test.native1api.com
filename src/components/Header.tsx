import React from 'react';
import {
  ShieldCheck,
  Server,
  Database,
  Unlock,
  Lock,
  LogOut,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import type { RouterConfig } from '../types';

interface HeaderProps {
  user: { email: string; name: string };
  config: RouterConfig;
  neonStatus: { isNeonConnected: boolean; error: string | null };
  onToggleBypass: () => void;
  onLogout: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  config,
  neonStatus,
  onToggleBypass,
  onLogout,
  onRefresh,
  isRefreshing,
}) => {
  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30 px-4 lg:px-8 py-3.5 transition-all">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Logo & Main Title */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-600/20 flex-shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white text-lg tracking-tight">Native1API</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 font-medium">
                Smart Router
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 font-medium">
                5x Markup
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
              <span>APInexGate Engine</span>
              <span>•</span>
              <span className="text-slate-300 flex items-center gap-1">
                <Server className="w-3 h-3 text-cyan-400" />
                Target: {config.activeTarget === 'test' ? 'test.native1api.com' : config.activeTarget === 'primary' ? 'api.apinex.bond/v1' : 'Smart Failover'}
              </span>
            </div>
          </div>
        </div>

        {/* Status Indicators & Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Neon Database Status */}
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs border ${
              neonStatus.isNeonConnected
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
            title={neonStatus.isNeonConnected ? 'Connected to Neon PostgreSQL' : 'Operating in local store (Ready for Neon connection)'}
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline font-mono">
              {neonStatus.isNeonConnected ? 'Neon DB: Active' : 'Neon DB: Ready'}
            </span>
          </div>

          {/* Paywall Bypass Toggle */}
          <button
            onClick={onToggleBypass}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              config.paywallBypassEnabled
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/20'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
            }`}
            title="Bypasses Native1API paywalls for test admin calls"
          >
            {config.paywallBypassEnabled ? (
              <>
                <Unlock className="w-3.5 h-3.5 text-amber-400" />
                <span>Paywall Bypass: ON</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>Paywall Bypass: OFF</span>
              </>
            )}
          </button>

          {/* Refresh State Button */}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition"
            title="Refresh router metrics"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
          </button>

          {/* User & Logout */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
            <span className="text-xs text-slate-300 font-mono hidden md:inline bg-slate-800/80 px-2.5 py-1 rounded-md border border-slate-700/50">
              {user.email}
            </span>
            <button
              onClick={onLogout}
              className="p-1.5 text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-lg transition"
              title="Lock Gateway / Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
