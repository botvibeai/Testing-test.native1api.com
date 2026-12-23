import React, { useState } from 'react';
import {
  Server,
  Database,
  ShieldAlert,
  Save,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Layers,
  Zap,
} from 'lucide-react';
import type { RouterConfig } from '../types';

interface RouterConfigViewProps {
  config: RouterConfig;
  neonStatus: { isNeonConnected: boolean; error: string | null };
  onUpdateConfig: (newConfig: Partial<RouterConfig>) => Promise<void>;
  onTestNeonDb: (databaseUrl: string) => Promise<{ connected: boolean; message: string }>;
  onRefreshMetrics: () => void;
}

export const RouterConfigView: React.FC<RouterConfigViewProps> = ({
  config,
  neonStatus,
  onUpdateConfig,
  onTestNeonDb,
  onRefreshMetrics,
}) => {
  const [formData, setFormData] = useState<RouterConfig>({ ...config });
  const [dbInput, setDbInput] = useState<string>(config.databaseUrl || '');
  const [testingDb, setTestingDb] = useState<boolean>(false);
  const [dbTestResult, setDbTestResult] = useState<{ connected: boolean; message: string } | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    try {
      await onUpdateConfig({
        ...formData,
        databaseUrl: dbInput.trim(),
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      onRefreshMetrics();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleTestDatabase = async () => {
    setTestingDb(true);
    setDbTestResult(null);
    try {
      const res = await onTestNeonDb(dbInput.trim());
      setDbTestResult(res);
      onRefreshMetrics();
    } catch (err: any) {
      setDbTestResult({ connected: false, message: err.message || 'Connection test failed' });
    } finally {
      setTestingDb(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Router Core Configuration */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Server className="w-5 h-5 text-indigo-400" />
                Smart Router &amp; Upstream Endpoints
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Configure primary, test, and failover endpoints modeled after APInexGate rules.
              </p>
            </div>
            {saveSuccess && (
              <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved &amp; Active
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Active Routing Target */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Active Routing Mode
              </label>
              <select
                value={formData.activeTarget}
                onChange={(e) => setFormData({ ...formData, activeTarget: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="smart_failover">Smart Failover (test.native1api.com &rarr; apinex.bond)</option>
                <option value="test">Direct Test: test.native1api.com</option>
                <option value="primary">Direct Primary: apinex.bond</option>
                <option value="mock_simulation">Local Simulation (Instant Mock Test)</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Smart Failover tests your custom endpoint first and automatically falls back if unavailable.
              </p>
            </div>

            {/* Markup Multiplier */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Markup Multiplier (Default: 5x)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min="1.0"
                  value={formData.markupMultiplier}
                  onChange={(e) => setFormData({ ...formData, markupMultiplier: parseFloat(e.target.value) || 5.0 })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  required
                />
                <span className="absolute right-3.5 top-2.5 text-xs text-amber-400 font-bold">x Price</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Multiplies apinex.bond base prices by 5x across all text, image, video, and voice calls.
              </p>
            </div>

            {/* Test Base URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Test Endpoint URL (test.native1api.com)
              </label>
              <input
                type="text"
                value={formData.testBaseUrl}
                onChange={(e) => setFormData({ ...formData, testBaseUrl: e.target.value })}
                placeholder="https://test.native1api.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                required
              />
            </div>

            {/* Primary Upstream Base URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Primary Upstream URL (apinex.bond)
              </label>
              <input
                type="text"
                value={formData.primaryUpstreamUrl}
                onChange={(e) => setFormData({ ...formData, primaryUpstreamUrl: e.target.value })}
                placeholder="https://apinex.bond"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                required
              />
            </div>

            {/* Production Native1API URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Production Gateway URL (native1api.com)
              </label>
              <input
                type="text"
                value={formData.prodBaseUrl}
                onChange={(e) => setFormData({ ...formData, prodBaseUrl: e.target.value })}
                placeholder="https://native1api.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            {/* Upstream API Key */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Upstream Provider API Key (Optional)
              </label>
              <input
                type="password"
                value={formData.upstreamApiKey}
                onChange={(e) => setFormData({ ...formData, upstreamApiKey: e.target.value })}
                placeholder="sk-apinex-..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          {/* Paywall Bypass Switch */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-between p-4 rounded-xl bg-slate-950/60 border border-slate-800">
            <div className="flex items-start gap-3">
              <Zap className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-sm font-semibold text-white">Paywall Bypass Mode</span>
                <p className="text-xs text-slate-400 mt-0.5">
                  Allows michael@native1api.com to bypass paywall restrictions on Native1API.com for seamless testing.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={formData.paywallBypassEnabled}
                onChange={(e) => setFormData({ ...formData, paywallBypassEnabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>
        </div>

        {/* Neon Database Persistence Configuration */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Database className="w-5 h-5 text-emerald-400" />
                Neon PostgreSQL Database Persistence
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Connect your Neon serverless database to persist token balances, 5x accounting ledgers, and logs.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-xs px-3 py-1 rounded-full border ${
                  neonStatus.isNeonConnected
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {neonStatus.isNeonConnected ? 'Connected' : 'Local Store Standby'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Neon Database Connection String (DATABASE_URL)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={dbInput}
                onChange={(e) => setDbInput(e.target.value)}
                placeholder="postgres://user:password@ep-sample-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <button
                type="button"
                onClick={handleTestDatabase}
                disabled={testingDb}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-medium transition flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {testingDb ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Testing...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5" />
                    <span>Test &amp; Connect</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Supports any Neon Postgres connection string with pooler or direct SSL mode.
            </p>
          </div>

          {dbTestResult && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 border ${
                dbTestResult.connected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {dbTestResult.connected ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
              )}
              <span>{dbTestResult.message}</span>
            </div>
          )}
        </div>

        {/* Submit Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl font-medium text-sm text-white bg-indigo-600 hover:bg-indigo-500 transition shadow-lg shadow-indigo-600/20 flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Applying Router Rules...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Router Settings</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
