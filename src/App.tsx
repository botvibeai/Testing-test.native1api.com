/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Terminal,
  Server,
  DollarSign,
  Activity,
  Key,
  ShieldAlert,
} from 'lucide-react';
import { LoginGate } from './components/LoginGate';
import { Header } from './components/Header';
import { StatsBar } from './components/StatsBar';
import { Playground } from './components/Playground';
import { RouterConfigView } from './components/RouterConfigView';
import { PricingTable } from './components/PricingTable';
import { LogsView } from './components/LogsView';
import { ApiKeysView } from './components/ApiKeysView';
import type {
  User,
  TokenBalance,
  RouterConfig,
  ModalityPricing,
  GatewayApiKey,
  RequestLog,
} from './types';

const DEFAULT_CONFIG: RouterConfig = {
  primaryUpstreamUrl: 'https://api.apinex.bond/v1',
  testBaseUrl: 'https://test.native1api.com',
  prodBaseUrl: 'https://test.native1api.com/v1',
  activeTarget: 'smart_failover',
  upstreamApiKey: '',
  native1ApiKey: '',
  paywallBypassEnabled: true,
  markupMultiplier: 5.0,
  enableStream: true,
  timeoutMs: 15000,
};

const DEFAULT_BALANCE: TokenBalance = {
  freeTokens: 12000000,
  maxFreeTokens: 12000000,
  paidTokens: 5000000,
  maxPaidTokens: 5000000,
  totalTokensUsed: 0,
  freeTokensUsed: 0,
  paidTokensUsed: 0,
  baseCostTotal: 0,
  markedUpCostTotal: 0,
  lastUpdated: new Date().toISOString(),
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'playground' | 'router' | 'pricing' | 'logs' | 'keys'>('playground');

  const [config, setConfig] = useState<RouterConfig>(DEFAULT_CONFIG);
  const [balance, setBalance] = useState<TokenBalance>(DEFAULT_BALANCE);
  const [pricing, setPricing] = useState<ModalityPricing[]>([]);
  const [apiKeys, setApiKeys] = useState<GatewayApiKey[]>([]);
  const [logs, setLogs] = useState<RequestLog[]>([]);
  const [neonStatus, setNeonStatus] = useState<{ isNeonConnected: boolean; error: string | null }>({
    isNeonConnected: false,
    error: null,
  });
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Check auth on load
  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      if (data.authenticated && data.user) {
        setCurrentUser(data.user);
      } else {
        setCurrentUser(null);
      }
    } catch {
      setCurrentUser(null);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  // Fetch all gateway data
  const fetchData = useCallback(async () => {
    if (!currentUser) return;
    setIsRefreshing(true);
    try {
      const [configRes, balanceRes, pricingRes, keysRes, logsRes, dbRes] = await Promise.all([
        fetch('/api/config'),
        fetch('/api/balance'),
        fetch('/api/pricing'),
        fetch('/api/keys'),
        fetch('/api/logs'),
        fetch('/api/db/status'),
      ]);

      if (configRes.ok) {
        const loadedConfig = await configRes.json();
        const cachedKey = localStorage.getItem('n1_locked_upstream_key');
        if (!loadedConfig.upstreamApiKey && cachedKey) {
          // Resiliently re-lock cached key to server
          fetch('/api/config/lock-key', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey: cachedKey }),
          }).catch(() => {});
          loadedConfig.upstreamApiKey = cachedKey;
        } else if (loadedConfig.upstreamApiKey) {
          localStorage.setItem('n1_locked_upstream_key', loadedConfig.upstreamApiKey);
        }
        setConfig(loadedConfig);
      }
      if (balanceRes.ok) setBalance(await balanceRes.json());
      if (pricingRes.ok) setPricing(await pricingRes.json());
      if (keysRes.ok) setApiKeys(await keysRes.json());
      if (logsRes.ok) setLogs(await logsRes.json());
      if (dbRes.ok) setNeonStatus(await dbRes.json());
    } catch (err) {
      console.error('Failed to fetch gateway state:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [currentUser]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (currentUser) {
      fetchData();
    }
  }, [currentUser, fetchData]);

  const handleLoginSuccess = (user: { email: string; name: string }) => {
    setCurrentUser({ email: user.email, role: 'admin', name: user.name });
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setCurrentUser(null);
  };

  const handleToggleBypass = async () => {
    const updated = !config.paywallBypassEnabled;
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paywallBypassEnabled: updated }),
    });
    if (res.ok) {
      const newConfig = await res.json();
      setConfig(newConfig);
    }
  };

  const handleUpdateConfig = async (newConfig: Partial<RouterConfig>) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
    });
    if (res.ok) {
      const saved = await res.json();
      setConfig(saved);
    }
  };

  const handleTestNeonDb = async (databaseUrl: string) => {
    const res = await fetch('/api/db/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ databaseUrl }),
    });
    const result = await res.json();
    setNeonStatus({ isNeonConnected: result.connected, error: result.connected ? null : result.message });
    return result;
  };

  const handleResetBalance = async () => {
    const res = await fetch('/api/balance/reset', { method: 'POST' });
    if (res.ok) {
      const reset = await res.json();
      setBalance(reset);
    }
  };

  const handleAdjustBalance = async (freeTokens: number, paidTokens: number) => {
    const res = await fetch('/api/balance/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ freeTokens, paidTokens }),
    });
    if (res.ok) {
      const updated = await res.json();
      setBalance(updated);
    }
  };

  const handleUpdatePricing = async (updatedPricing: ModalityPricing[]) => {
    const res = await fetch('/api/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedPricing),
    });
    if (res.ok) {
      const saved = await res.json();
      setPricing(saved);
    }
  };

  const handleCreateApiKey = async (name: string) => {
    const res = await fetch('/api/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const newKey = await res.json();
      setApiKeys([newKey, ...apiKeys]);
    }
  };

  const handleDeleteApiKey = async (id: string) => {
    const res = await fetch(`/api/keys/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setApiKeys(apiKeys.filter((k) => k.id !== id));
    }
  };

  const handleClearLogs = async () => {
    const res = await fetch('/api/logs', { method: 'DELETE' });
    if (res.ok) {
      setLogs([]);
    }
  };

  // Auth checking state
  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
          <span className="text-xs text-slate-400 font-mono">Authenticating Gateway Gate...</span>
        </div>
      </div>
    );
  }

  // Gate enforcement: Michael@native1api.com only
  if (!currentUser) {
    return <LoginGate onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Top Header */}
      <Header
        user={currentUser}
        config={config}
        neonStatus={neonStatus}
        onToggleBypass={handleToggleBypass}
        onLogout={handleLogout}
        onRefresh={fetchData}
        isRefreshing={isRefreshing}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-8 py-6 space-y-6">
        {/* Token Balance & 5x Ledger Bar */}
        <StatsBar
          balance={balance}
          config={config}
          onResetBalance={handleResetBalance}
          onAdjustBalance={handleAdjustBalance}
        />

        {/* Navigation Tabs */}
        <div className="border-b border-slate-800 flex items-center justify-between gap-4 overflow-x-auto">
          <nav className="flex space-x-2 py-1">
            <button
              onClick={() => setActiveTab('playground')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'playground'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Terminal className="w-4 h-4" />
              <span>API Playground</span>
            </button>

            <button
              onClick={() => setActiveTab('router')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'router'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Server className="w-4 h-4" />
              <span>Router &amp; Endpoints</span>
            </button>

            <button
              onClick={() => setActiveTab('pricing')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'pricing'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <DollarSign className="w-4 h-4" />
              <span>5x Pricing Rules</span>
            </button>

            <button
              onClick={() => setActiveTab('logs')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'logs'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Logs &amp; Ledger ({logs.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('keys')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'keys'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Key className="w-4 h-4" />
              <span>Keys &amp; Snippets</span>
            </button>
          </nav>
        </div>

        {/* Tab Views */}
        {activeTab === 'playground' && (
          <Playground
            config={config}
            apiKeys={apiKeys}
            onRefreshMetrics={fetchData}
            onCreateApiKey={handleCreateApiKey}
            onDeleteApiKey={handleDeleteApiKey}
          />
        )}

        {activeTab === 'router' && (
          <RouterConfigView
            config={config}
            neonStatus={neonStatus}
            onUpdateConfig={handleUpdateConfig}
            onTestNeonDb={handleTestNeonDb}
            onRefreshMetrics={fetchData}
          />
        )}

        {activeTab === 'pricing' && (
          <PricingTable
            pricing={pricing}
            config={config}
            onUpdatePricing={handleUpdatePricing}
          />
        )}

        {activeTab === 'logs' && (
          <LogsView
            logs={logs}
            onClearLogs={handleClearLogs}
            onRefresh={fetchData}
            isRefreshing={isRefreshing}
          />
        )}

        {activeTab === 'keys' && (
          <ApiKeysView
            apiKeys={apiKeys}
            onCreateKey={handleCreateApiKey}
            onDeleteKey={handleDeleteApiKey}
          />
        )}
      </main>
    </div>
  );
}
