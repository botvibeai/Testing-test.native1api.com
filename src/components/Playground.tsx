import React, { useState } from 'react';
import {
  Play,
  Copy,
  Check,
  Zap,
  Terminal,
  Activity,
  DollarSign,
  Clock,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import type { RouterConfig, RequestLog } from '../types';

interface PlaygroundProps {
  config: RouterConfig;
  onRefreshMetrics: () => void;
}

export const Playground: React.FC<PlaygroundProps> = ({ config, onRefreshMetrics }) => {
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('/v1/chat/completions');
  const [selectedModel, setSelectedModel] = useState<string>('gpt-4o');
  const [stream, setStream] = useState<boolean>(true);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    'You are a smart router assistant verifying Native1API endpoints and 5x pricing rules.'
  );
  const [userMessage, setUserMessage] = useState<string>(
    'Test ping to Native1API.com smart router. Verify ApinexGate rules and bypass paywall.'
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [responseOutput, setResponseOutput] = useState<string>('');
  const [lastUsage, setLastUsage] = useState<any>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const applyPreset = (preset: 'basic' | 'bypass' | 'pricing' | 'image') => {
    if (preset === 'basic') {
      setSelectedEndpoint('/v1/chat/completions');
      setSelectedModel('gpt-4o');
      setUserMessage('Test ping to Native1API.com smart router. Verify ApinexGate rules and bypass paywall.');
    } else if (preset === 'bypass') {
      setSelectedEndpoint('/v1/chat/completions');
      setSelectedModel('claude-3-5-sonnet');
      setUserMessage('Simulate a heavy 2,000 token prompt to verify paywall bypass with zero rate-limit blocks.');
    } else if (preset === 'pricing') {
      setSelectedEndpoint('/v1/chat/completions');
      setSelectedModel('gpt-4o-mini');
      setUserMessage('Calculate 5x price difference over apinex.bond baseline for 1M prompt tokens.');
    } else if (preset === 'image') {
      setSelectedEndpoint('/v1/images/generations');
      setSelectedModel('dall-e-3');
      setUserMessage('A high-tech digital smart API gateway routing network with neon cyan data streams.');
    }
  };

  const handleSendRequest = async () => {
    setLoading(true);
    setResponseOutput('');
    setLastUsage(null);

    const startTime = performance.now();

    try {
      if (selectedEndpoint === '/v1/models') {
        const res = await fetch('/v1/models');
        const data = await res.json();
        setResponseOutput(JSON.stringify(data, null, 2));
        setLastUsage({
          latency: Math.round(performance.now() - startTime),
          endpoint: '/v1/models',
          model: 'system',
          tokens: 0,
          markedUpCost: 0,
          chargedFrom: 'free',
        });
        onRefreshMetrics();
        return;
      }

      if (selectedEndpoint === '/v1/images/generations') {
        const res = await fetch('/v1/images/generations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: userMessage,
            model: selectedModel,
            n: 1,
            size: '1024x1024',
          }),
        });
        const data = await res.json();
        setResponseOutput(JSON.stringify(data, null, 2));
        const latency = Math.round(performance.now() - startTime);
        setLastUsage({
          latency,
          endpoint: '/v1/images/generations',
          model: selectedModel,
          promptTokens: 100,
          completionTokens: 500,
          tokens: 600,
          baseCost: 0.02,
          markedUpCost: 0.10, // 5x
          chargedFrom: res.headers.get('x-native1-charged-from') || 'bypassed',
        });
        onRefreshMetrics();
        return;
      }

      // Default: /v1/chat/completions
      const payload = {
        model: selectedModel,
        stream,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
      };

      if (!stream) {
        const res = await fetch('/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        setResponseOutput(JSON.stringify(data, null, 2));
        const latency = Math.round(performance.now() - startTime);

        setLastUsage({
          latency,
          endpoint: '/v1/chat/completions',
          model: selectedModel,
          promptTokens: data?.usage?.prompt_tokens || 10,
          completionTokens: data?.usage?.completion_tokens || 50,
          tokens: data?.usage?.total_tokens || 60,
          baseCost: ((data?.usage?.total_tokens || 60) / 1000000) * 0.15,
          markedUpCost: (((data?.usage?.total_tokens || 60) / 1000000) * 0.15) * (config.markupMultiplier || 5.0),
          chargedFrom: res.headers.get('x-native1-charged-from') || (config.paywallBypassEnabled ? 'bypassed' : 'free'),
        });
      } else {
        // SSE streaming
        const res = await fetch('/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.body) {
          throw new Error('No response body returned from stream');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let accumulatedText = '';
        let chunkCount = 0;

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
                const deltaContent = parsed.choices?.[0]?.delta?.content || '';
                accumulatedText += deltaContent;
                chunkCount++;
                setResponseOutput(accumulatedText);
              } catch {
                // partial line or ignore
              }
            }
          }
        }

        const latency = Math.round(performance.now() - startTime);
        const approxTokens = Math.max(20, Math.ceil(accumulatedText.length / 4));
        setLastUsage({
          latency,
          endpoint: '/v1/chat/completions (Stream)',
          model: selectedModel,
          promptTokens: Math.ceil((systemPrompt.length + userMessage.length) / 4),
          completionTokens: approxTokens,
          tokens: approxTokens + 20,
          baseCost: ((approxTokens + 20) / 1000000) * 0.15,
          markedUpCost: (((approxTokens + 20) / 1000000) * 0.15) * (config.markupMultiplier || 5.0),
          chargedFrom: res.headers.get('x-native1-charged-from') || (config.paywallBypassEnabled ? 'bypassed' : 'free'),
        });
      }

      onRefreshMetrics();
    } catch (err: any) {
      setResponseOutput(`[Gateway Error]: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyOutput = () => {
    navigator.clipboard.writeText(responseOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Presets */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Terminal className="w-4 h-4 text-indigo-400" />
            OpenAI Compatible Gateway Playground
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Test requests routed to {config.activeTarget === 'test' ? 'test.native1api.com' : 'apinex.bond'} with real-time 5x pricing ledger deduction.
          </p>
        </div>

        {/* Preset quick buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">Presets:</span>
          <button
            onClick={() => applyPreset('basic')}
            className="px-2.5 py-1 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            Basic Ping
          </button>
          <button
            onClick={() => applyPreset('bypass')}
            className="px-2.5 py-1 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 transition"
          >
            Paywall Probe
          </button>
          <button
            onClick={() => applyPreset('pricing')}
            className="px-2.5 py-1 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-indigo-300 transition"
          >
            5x Pricing Check
          </button>
          <button
            onClick={() => applyPreset('image')}
            className="px-2.5 py-1 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-cyan-300 transition"
          >
            Image Gen
          </button>
        </div>
      </div>

      {/* Main Request & Response Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Request Builder */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Request Parameters
              </span>
              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-400 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stream}
                    onChange={(e) => setStream(e.target.checked)}
                    disabled={selectedEndpoint !== '/v1/chat/completions'}
                    className="rounded bg-slate-800 border-slate-700 text-indigo-500 focus:ring-0"
                  />
                  <span>Stream (SSE)</span>
                </label>
              </div>
            </div>

            {/* Endpoint Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Endpoint</label>
                <select
                  value={selectedEndpoint}
                  onChange={(e) => setSelectedEndpoint(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="/v1/chat/completions">POST /v1/chat/completions</option>
                  <option value="/v1/images/generations">POST /v1/images/generations</option>
                  <option value="/v1/models">GET /v1/models</option>
                </select>
              </div>

              {/* Model Selector */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Model</label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  disabled={selectedEndpoint === '/v1/models'}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="gpt-4o">gpt-4o (Smart Default)</option>
                  <option value="gpt-4o-mini">gpt-4o-mini (Fast / Cheap)</option>
                  <option value="claude-3-5-sonnet">claude-3-5-sonnet</option>
                  <option value="deepseek-chat">deepseek-chat</option>
                  <option value="dall-e-3">dall-e-3 (Image Generation)</option>
                  <option value="text-embedding-3-small">text-embedding-3-small</option>
                </select>
              </div>
            </div>

            {selectedEndpoint === '/v1/chat/completions' && (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">System Prompt</label>
                <input
                  type="text"
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                {selectedEndpoint === '/v1/images/generations' ? 'Image Prompt' : 'User Prompt / Payload'}
              </label>
              <textarea
                value={userMessage}
                onChange={(e) => setUserMessage(e.target.value)}
                rows={4}
                disabled={selectedEndpoint === '/v1/models'}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono resize-none"
              />
            </div>

            <button
              onClick={handleSendRequest}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl font-medium text-xs text-white bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 transition shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Routing to Upstream...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Send Request to Native1API Gateway</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Live Response & Billing Inspector */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col h-full min-h-[380px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                Gateway Response Output
              </span>
              <button
                onClick={handleCopyOutput}
                disabled={!responseOutput}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition disabled:opacity-40"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {/* Response Console */}
            <div className="flex-1 bg-slate-950 rounded-xl p-4 font-mono text-xs text-slate-200 overflow-y-auto max-h-[300px] border border-slate-800/80 whitespace-pre-wrap leading-relaxed">
              {responseOutput ? (
                responseOutput
              ) : (
                <div className="text-slate-600 italic flex items-center justify-center h-full">
                  Click &ldquo;Send Request&rdquo; to test your Native1API Smart Router endpoint.
                </div>
              )}
            </div>

            {/* Real-time Usage & 5x Billing Inspector */}
            {lastUsage && (
              <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block">Latency</span>
                  <span className="text-cyan-400 font-bold flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {lastUsage.latency} ms
                  </span>
                </div>

                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block">Tokens</span>
                  <span className="text-white font-bold">{lastUsage.tokens || 0}</span>
                </div>

                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block">5x Marked Cost</span>
                  <span className="text-amber-400 font-bold flex items-center gap-0.5">
                    <DollarSign className="w-3 h-3" />
                    {Number(lastUsage.markedUpCost || 0).toFixed(5)}
                  </span>
                </div>

                <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block">Bucket</span>
                  <span className={`font-bold capitalize ${
                    lastUsage.chargedFrom === 'free' ? 'text-emerald-400' :
                    lastUsage.chargedFrom === 'paid' ? 'text-indigo-400' : 'text-amber-400'
                  }`}>
                    {lastUsage.chargedFrom}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
