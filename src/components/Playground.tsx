import React, { useState, useEffect } from 'react';
import {
  Play,
  Copy,
  Check,
  Plus,
  Key,
  Lock,
  Unlock,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Terminal,
  Activity,
  DollarSign,
  Clock,
  Trash2,
  Code2,
} from 'lucide-react';
import type { RouterConfig, GatewayApiKey } from '../types';

interface PlaygroundProps {
  config: RouterConfig;
  apiKeys: GatewayApiKey[];
  onRefreshMetrics: () => void;
  onCreateApiKey: (name: string) => Promise<void>;
  onDeleteApiKey: (id: string) => Promise<void>;
}

export const Playground: React.FC<PlaygroundProps> = ({
  config,
  apiKeys,
  onRefreshMetrics,
  onCreateApiKey,
  onDeleteApiKey,
}) => {
  // Pure middleman model input: simple string, no complex restrictions!
  const [modelName, setModelName] = useState<string>('gpt-4o');
  const [userPrompt, setUserPrompt] = useState<string>(
    'Test ping through Native1API middleman. Forward to apinex.bond and verify 5x markup accounting.'
  );
  const [stream, setStream] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [responseOutput, setResponseOutput] = useState<string>('');
  const [lastUsage, setLastUsage] = useState<any>(null);
  const [copiedResponse, setCopiedResponse] = useState<boolean>(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // Upstream key lock-in state
  const [upstreamKeyInput, setUpstreamKeyInput] = useState<string>(config.upstreamApiKey || '');
  const [lockingKey, setLockingKey] = useState<boolean>(false);
  const [keyLockMsg, setKeyLockMsg] = useState<string | null>(null);
  const [keyLockErr, setKeyLockErr] = useState<string | null>(null);

  // New key creation state
  const [newKeyLabel, setNewKeyLabel] = useState<string>('');
  const [generatingKey, setGeneratingKey] = useState<boolean>(false);

  useEffect(() => {
    setUpstreamKeyInput(config.upstreamApiKey || '');
  }, [config.upstreamApiKey]);

  const gatewayApiUrl = `${(config.testBaseUrl || 'https://test.native1api.com').replace(/\/+$/, '')}/v1`;
  const supplierApiUrl = config.primaryUpstreamUrl || 'https://api.apinex.bond/v1';
  const isUpstreamLocked = Boolean(config.upstreamApiKey && config.upstreamApiKey.trim());
  const upstreamFingerprint = isUpstreamLocked
    ? `${config.upstreamApiKey.slice(0, 8)}...${config.upstreamApiKey.slice(-4)}`
    : 'Not Locked';

  const activeGatewayKey = apiKeys[0]?.key || 'sk-your-generated-key-here';

  // Handle locking in upstream Apinex key
  const handleLockUpstreamKey = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLockingKey(true);
    setKeyLockMsg(null);
    setKeyLockErr(null);
    try {
      const res = await fetch('/api/config/lock-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: upstreamKeyInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to lock key');
      }
      localStorage.setItem('n1_locked_upstream_key', upstreamKeyInput.trim());
      setKeyLockMsg('Upstream Supplier Key Locked In!');
      setTimeout(() => setKeyLockMsg(null), 3000);
      onRefreshMetrics();
    } catch (err: any) {
      setKeyLockErr(err.message || 'Failed to lock key');
    } finally {
      setLockingKey(false);
    }
  };

  // Handle generating new OpenAI API key
  const handleCreateOpenAiKey = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setGeneratingKey(true);
    try {
      const label = newKeyLabel.trim() || `Client Key ${apiKeys.length + 1}`;
      await onCreateApiKey(label);
      setNewKeyLabel('');
      onRefreshMetrics();
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    if (id === 'response') {
      setCopiedResponse(true);
      setTimeout(() => setCopiedResponse(false), 2000);
    } else {
      setCopiedKeyId(id);
      setTimeout(() => setCopiedKeyId(null), 2000);
    }
  };

  // Test send request through the middleman
  const handleSendTest = async () => {
    setLoading(true);
    setResponseOutput('');
    setLastUsage(null);

    const startTime = performance.now();
    const effectiveModel = modelName.trim() || 'gpt-4o';

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activeGatewayKey) {
        headers['Authorization'] = `Bearer ${activeGatewayKey}`;
      }

      const payload = {
        model: effectiveModel,
        stream,
        messages: [{ role: 'user', content: userPrompt }],
      };

      if (!stream) {
        const res = await fetch('/v1/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        setResponseOutput(JSON.stringify(data, null, 2));
        const latency = Math.round(performance.now() - startTime);

        if (res.ok) {
          const totalTokens = data?.usage?.total_tokens ?? 0;
          setLastUsage({
            status: res.status,
            latency,
            model: data?.model || effectiveModel,
            promptTokens: data?.usage?.prompt_tokens ?? 0,
            completionTokens: data?.usage?.completion_tokens ?? 0,
            tokens: totalTokens,
            markedUpCost: ((totalTokens / 1000000) * 0.15) * (config.markupMultiplier || 5.0),
            chargedFrom: res.headers.get('x-native1-charged-from') || 'free',
          });
        } else {
          setLastUsage({
            status: res.status,
            latency,
            model: effectiveModel,
            tokens: 0,
            markedUpCost: 0,
            chargedFrom: 'not billed',
          });
        }
      } else {
        const res = await fetch('/v1/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });

        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('text/event-stream')) {
          const data = await res.json().catch(async () => ({ raw: await res.text() }));
          setResponseOutput(JSON.stringify(data, null, 2));
          setLastUsage({
            status: res.status,
            latency: Math.round(performance.now() - startTime),
            model: effectiveModel,
            tokens: 0,
            markedUpCost: 0,
            chargedFrom: res.ok ? (res.headers.get('x-native1-charged-from') || 'free') : 'not billed',
          });
          onRefreshMetrics();
          return;
        }

        if (!res.body) throw new Error('No stream body returned');

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const textChunk = decoder.decode(value, { stream: true });
          const lines = textChunk.split('\n');

          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('data: ') && trimmed !== 'data: [DONE]') {
              try {
                const parsed = JSON.parse(trimmed.slice(6));
                const delta = parsed.choices?.[0]?.delta?.content || '';
                accumulated += delta;
                setResponseOutput(accumulated);
              } catch {
                // partial chunk
              }
            }
          }
        }

        const latency = Math.round(performance.now() - startTime);
        const approxPrompt = Math.ceil(userPrompt.length / 4);
        const approxCompletion = Math.ceil(accumulated.length / 4);
        const total = approxPrompt + approxCompletion;
        setLastUsage({
          status: res.status,
          latency,
          model: effectiveModel,
          promptTokens: approxPrompt,
          completionTokens: approxCompletion,
          tokens: total,
          markedUpCost: ((total / 1000000) * 0.15) * (config.markupMultiplier || 5.0),
          chargedFrom: res.headers.get('x-native1-charged-from') || 'free',
        });
      }

      onRefreshMetrics();
    } catch (err: any) {
      setResponseOutput(`[Middleman Error]: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. UPSTREAM APINEX KEY LOCK-IN BAR */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center text-white flex-shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-sm">Upstream Apinex API Key</span>
                {isUpstreamLocked ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    LOCKED &amp; PERSISTENT ({upstreamFingerprint})
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    NOT LOCKED (KEY REQUIRED)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                The middleman forwards all incoming requests to <code className="text-cyan-400 font-mono">{supplierApiUrl}</code> using this key.
              </p>
            </div>
          </div>

          {/* Quick Lock-In Form */}
          <form onSubmit={handleLockUpstreamKey} className="flex items-center gap-2 w-full md:w-auto">
            <input
              type="password"
              value={upstreamKeyInput}
              onChange={(e) => setUpstreamKeyInput(e.target.value)}
              placeholder="Paste apinex.bond key (sk-...)"
              className="flex-1 md:w-64 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={lockingKey || !upstreamKeyInput.trim()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{lockingKey ? 'Locking...' : 'Lock In Key'}</span>
            </button>
          </form>
        </div>

        {keyLockMsg && (
          <div className="mt-3 text-xs font-mono text-emerald-400 bg-emerald-500/10 p-2 rounded-lg border border-emerald-500/20">
            {keyLockMsg}
          </div>
        )}
        {keyLockErr && (
          <div className="mt-3 text-xs font-mono text-rose-300 bg-rose-500/10 p-2 rounded-lg border border-rose-500/30">
            {keyLockErr}
          </div>
        )}
      </div>

      {/* 2. CREATE OPENAI API KEYS (FOR YOUR CLIENTS / TEST TOOLS) */}
      <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Key className="w-5 h-5 text-indigo-400" />
              <h3 className="font-bold text-white text-sm">Created OpenAI API Keys</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 font-mono">
                {apiKeys.length} Active
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Give these keys to your OpenAI clients, Python scripts, or test tools. They authenticate directly against this middleman.
            </p>
          </div>

          {/* 1-Click Key Generator Form */}
          <form onSubmit={handleCreateOpenAiKey} className="flex items-center gap-2">
            <input
              type="text"
              value={newKeyLabel}
              onChange={(e) => setNewKeyLabel(e.target.value)}
              placeholder="Label (e.g. Test Script)..."
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-44 font-mono"
            />
            <button
              type="submit"
              disabled={generatingKey}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-xs font-semibold text-white transition flex items-center gap-1.5 shadow-md shadow-indigo-600/30 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create OpenAI Key</span>
            </button>
          </form>
        </div>

        {/* Keys List */}
        <div className="space-y-2">
          {apiKeys.map((k) => (
            <div
              key={k.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800/80 font-mono text-xs hover:border-slate-700 transition"
            >
              <div className="flex items-center gap-3">
                <span className="font-sans font-semibold text-white">{k.name}</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700/60 text-slate-200 select-all font-mono">
                  {k.key}
                </span>
                <button
                  onClick={() => handleCopyText(k.key, k.id)}
                  className="p-1 text-slate-400 hover:text-white transition"
                  title="Copy Key"
                >
                  {copiedKeyId === k.id ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-4 text-slate-400 text-[11px]">
                <span>Used: {k.usageCount} requests</span>
                <button
                  onClick={() => onDeleteApiKey(k.id)}
                  className="text-slate-500 hover:text-rose-400 transition p-1"
                  title="Revoke Key"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Connection Snippet */}
        <div className="mt-3 pt-3 border-t border-slate-800/60 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs text-slate-400">
          <div className="font-mono">
            <span className="text-slate-500">Gateway Base URL: </span>
            <span className="text-indigo-400 font-bold">{gatewayApiUrl}</span>
            <span className="text-slate-500"> &rarr; Supplier: </span>
            <span className="text-cyan-400 font-bold">{supplierApiUrl}</span>
          </div>
          <span className="text-[11px] text-slate-500">
            Pass <code className="text-indigo-300">Authorization: Bearer &lt;key&gt;</code> with any model!
          </span>
        </div>
      </div>

      {/* 3. TRANSPARENT MIDDLEMAN TEST CONSOLE */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400" />
              Middleman Proxy Test
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Send any model name. The middleman passes it directly to Apinex, applies 5x pricing, and tracks tokens.
            </p>
          </div>

          <label className="text-xs text-slate-400 flex items-center gap-1.5 cursor-pointer font-mono">
            <input
              type="checkbox"
              checked={stream}
              onChange={(e) => setStream(e.target.checked)}
              className="rounded bg-slate-800 border-slate-700 text-indigo-500 focus:ring-0"
            />
            <span>Stream (SSE)</span>
          </label>
        </div>

        {/* Free-form Model Input & Prompt */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Model Name (Any model accepted by Apinex)
            </label>
            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="e.g. gpt-4o, claude-3-5-sonnet, deepseek-chat..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {/* Quick model chips */}
            <div className="flex flex-wrap gap-1 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setModelName('gpt-4o')}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                gpt-4o
              </button>
              <button
                type="button"
                onClick={() => setModelName('claude-3-5-sonnet-20241022')}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-purple-300"
              >
                claude-3.5
              </button>
              <button
                type="button"
                onClick={() => setModelName('deepseek-chat')}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300"
              >
                deepseek-chat
              </button>
              <button
                type="button"
                onClick={() => setModelName('gemini-2.0-flash')}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-blue-300"
              >
                gemini-2.0
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Prompt Message Payload
            </label>
            <textarea
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
            />
          </div>
        </div>

        <button
          onClick={handleSendTest}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-xl font-medium text-xs text-white bg-indigo-600 hover:bg-indigo-500 transition shadow-md shadow-indigo-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Forwarding to Apinex via Middleman...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Test Middleman Route (Model: {modelName || 'gpt-4o'})</span>
            </>
          )}
        </button>

        {/* Output Console & Ledger Inspector */}
        <div className="bg-slate-950 rounded-xl p-4 border border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>Response Stream</span>
            <button
              onClick={() => handleCopyText(responseOutput, 'response')}
              disabled={!responseOutput}
              className="text-xs text-slate-400 hover:text-white transition flex items-center gap-1 disabled:opacity-40"
            >
              {copiedResponse ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedResponse ? 'Copied' : 'Copy Response'}</span>
            </button>
          </div>

          <pre className="font-mono text-xs text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
            {responseOutput || (
              <span className="text-slate-600 italic">
                Send a test request to verify the middleman forwarding and 5x markup calculation.
              </span>
            )}
          </pre>

          {lastUsage && (
            <div className="pt-3 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono">
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">HTTP</span>
                <span className={`font-bold ${lastUsage.status >= 400 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {lastUsage.status || 200}
                </span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Latency</span>
                <span className="text-cyan-400 font-bold">{lastUsage.latency} ms</span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Tokens</span>
                <span className="text-white font-bold">{lastUsage.tokens}</span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">5x Price Billed</span>
                <span className="text-amber-400 font-bold">${Number(lastUsage.markedUpCost).toFixed(5)}</span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block">Bucket</span>
                <span className="text-emerald-400 font-bold capitalize">{lastUsage.chargedFrom}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
