import React, { useState, useEffect } from 'react';
import {
  Server,
  Database,
  Save,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Zap,
  Lock,
  Unlock,
  Key,
  Eye,
  EyeOff,
  Sparkles,
  Layers,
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
  const [apiKeyInput, setApiKeyInput] = useState<string>(config.upstreamApiKey || '');
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [keyLocking, setKeyLocking] = useState<boolean>(false);
  const [keyLockedSuccess, setKeyLockedSuccess] = useState<boolean>(false);
  const [keyLockError, setKeyLockError] = useState<string | null>(null);

  const [dbInput, setDbInput] = useState<string>(config.databaseUrl || '');
  const [testingDb, setTestingDb] = useState<boolean>(false);
  const [dbTestResult, setDbTestResult] = useState<{ connected: boolean; message: string } | null>(null);

  const [discoveringModels, setDiscoveringModels] = useState<boolean>(false);
  const [modelDiscoveryMsg, setModelDiscoveryMsg] = useState<string | null>(null);

  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Sync state when config updates from parent/backend
  useEffect(() => {
    setFormData({ ...config });
    setApiKeyInput(config.upstreamApiKey || '');
    setDbInput(config.databaseUrl || '');
  }, [config]);

  // Dedicated Lock In API Key Handler
  const handleLockInKey = async (overrideKey?: string) => {
    setKeyLocking(true);
    setKeyLockedSuccess(false);
    setKeyLockError(null);
    const keyToLock = (overrideKey !== undefined ? overrideKey : apiKeyInput).trim();

    try {
      const res = await fetch('/api/config/lock-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: keyToLock }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to lock key');

      if (keyToLock) {
        localStorage.setItem('n1_locked_upstream_key', keyToLock);
      } else {
        localStorage.removeItem('n1_locked_upstream_key');
      }

      setFormData((prev) => ({ ...prev, upstreamApiKey: keyToLock }));
      setKeyLockedSuccess(true);
      setTimeout(() => setKeyLockedSuccess(false), 3000);
      onRefreshMetrics();
    } catch (err: any) {
      setKeyLockError(err.message || 'Failed to lock key');
    } finally {
      setKeyLocking(false);
    }
  };

  // Discover live models from APInex unified endpoint
  const handleDiscoverModels = async () => {
    setDiscoveringModels(true);
    setModelDiscoveryMsg(null);
    try {
      const res = await fetch('/api/upstream/models');
      const data = await res.json();
      if (data.success && data.models?.length > 0) {
        setModelDiscoveryMsg(`Discovered ${data.models.length} live models from ${data.targetUrl} (${data.latencyMs}ms)!`);
        onRefreshMetrics();
      } else {
        setModelDiscoveryMsg(`Error (${data.statusCode || res.status}): ${data.error || 'No models returned from upstream'}`);
      }
    } catch (err: any) {
      setModelDiscoveryMsg(`Discovery notice: ${err.message}`);
    } finally {
      setDiscoveringModels(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    try {
      const cleanKey = apiKeyInput.trim();
      await onUpdateConfig({
        ...formData,
        upstreamApiKey: cleanKey,
        databaseUrl: dbInput.trim(),
      });
      if (cleanKey) {
        localStorage.setItem('n1_locked_upstream_key', cleanKey);
      }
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

  const isKeyLocked = Boolean(formData.upstreamApiKey && formData.upstreamApiKey.trim());
  const keyFingerprint = isKeyLocked
    ? `${formData.upstreamApiKey.slice(0, 8)}...${formData.upstreamApiKey.slice(-4)}`
    : 'None';

  return (
    <div className="space-y-6">
      {/* 1. DEDICATED API KEY LOCK-IN CARD */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/40 border border-indigo-500/30 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">Upstream API Key Lock-In</h3>
                {isKeyLocked ? (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <Lock className="w-3 h-3" />
                    LOCKED &amp; PERSISTENT
                  </span>
                ) : (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                    <Unlock className="w-3 h-3" />
                    NOT LOCKED (SIMULATION MODE)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Lock in your api.apinex.bond supplier API key to forward all models through this middleman gateway.
              </p>
            </div>
          </div>

          {/* Fingerprint indicator */}
          <div className="flex items-center gap-2">
            <div className="bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono text-slate-300">
              Active Key: <span className="text-indigo-400 font-bold">{keyFingerprint}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-semibold text-slate-300">
            Upstream Supplier API Key (api.apinex.bond)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type={showApiKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="sk-... (from api.apinex.bond)"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white transition"
                title={showApiKey ? 'Hide key' : 'Show key'}
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Instant Lock-in Button */}
            <button
              type="button"
              onClick={() => handleLockInKey()}
              disabled={keyLocking}
              className="px-5 py-2.5 rounded-xl font-medium text-xs text-white bg-indigo-600 hover:bg-indigo-500 transition shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {keyLocking ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Locking In...</span>
                </>
              ) : keyLockedSuccess ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Key Locked In!</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock In Key</span>
                </>
              )}
            </button>

            {/* Clear Button */}
            {isKeyLocked && (
              <button
                type="button"
                onClick={() => {
                  setApiKeyInput('');
                  handleLockInKey('');
                }}
                className="px-3.5 py-2.5 rounded-xl text-xs text-rose-400 hover:text-white hover:bg-rose-500/20 border border-rose-500/30 transition"
                title="Unlock and clear key"
              >
                Clear
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            Once locked in, this supplier key stays on the backend and authenticates every request forwarded to <code className="text-cyan-400 font-mono">{formData.primaryUpstreamUrl}</code>.
          </p>
          {keyLockError && (
            <div className="text-xs font-mono text-rose-300 bg-rose-500/10 p-2.5 rounded-lg border border-rose-500/30">
              {keyLockError}
            </div>
          )}
        </div>

        {/* Live Model Discovery from Apinex single unified endpoint */}
        <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Sparkles className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <span>
              Apinex Unified Architecture: One single endpoint routes to all OpenAI, Claude, DeepSeek, Gemini, and open models.
            </span>
          </div>
          <button
            type="button"
            onClick={handleDiscoverModels}
            disabled={discoveringModels}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${discoveringModels ? 'animate-spin' : ''}`} />
            <span>Fetch Models from Upstream</span>
          </button>
        </div>

        {modelDiscoveryMsg && (
          <div className="mt-2 text-xs font-mono text-cyan-300 bg-cyan-950/40 p-2.5 rounded-lg border border-cyan-800/50">
            {modelDiscoveryMsg}
          </div>
        )}
      </div>

      {/* 2. MAIN ROUTER CONFIGURATION FORM */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Server className="w-5 h-5 text-indigo-400" />
                Smart Router &amp; Endpoints Configuration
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
                value={formData.activeTarget === 'mock_simulation' ? 'mock_simulation' : 'primary'}
                onChange={(e) => setFormData({ ...formData, activeTarget: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="primary">Live Middleman Proxy (api.apinex.bond/v1)</option>
                <option value="mock_simulation">Offline Simulation (No Upstream Calls)</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Live mode forwards every request and /v1/models call straight to your supplier with zero fake fallbacks.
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
                Multiplies supplier base prices by 5x across all text, image, video, and voice calls.
              </p>
            </div>

            {/* Supplier Upstream Base URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Supplier Upstream URL (api.apinex.bond/v1)
              </label>
              <input
                type="text"
                value={formData.primaryUpstreamUrl}
                onChange={(e) => setFormData({ ...formData, primaryUpstreamUrl: e.target.value })}
                placeholder="https://api.apinex.bond/v1"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                required
              />
            </div>

            {/* This Gateway's Public URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                This Gateway Public URL (test.native1api.com)
              </label>
              <input
                type="text"
                value={formData.testBaseUrl}
                onChange={(e) => setFormData({ ...formData, testBaseUrl: e.target.value })}
                placeholder="https://test.native1api.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Clients call {formData.testBaseUrl.replace(/\/+$/, '')}/v1 — the gateway never proxies to itself.
              </p>
            </div>

            {/* Upstream Request Timeout */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Upstream Request Timeout (ms)
              </label>
              <input
                type="number"
                step="1000"
                min="1000"
                max="120000"
                value={formData.timeoutMs}
                onChange={(e) => setFormData({ ...formData, timeoutMs: parseInt(e.target.value, 10) || 15000 })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Hard cut-off ({((formData.timeoutMs || 15000) / 1000).toFixed(0)}s) so bad requests fail cleanly with HTTP 504 instead of hanging.
              </p>
            </div>

            {/* Paywall Bypass */}
            <div className="flex flex-col justify-end">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-semibold text-white">Paywall Bypass Mode</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.paywallBypassEnabled}
                    onChange={(e) => setFormData({ ...formData, paywallBypassEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* 3. NEON DATABASE PERSISTENCE CONFIGURATION */}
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
                <span>Save All Router Settings</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
