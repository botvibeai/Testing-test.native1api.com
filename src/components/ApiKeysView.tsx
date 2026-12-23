import React, { useState } from 'react';
import {
  Key,
  Plus,
  Trash2,
  Copy,
  Check,
  Code2,
  Terminal,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import type { GatewayApiKey } from '../types';

interface ApiKeysViewProps {
  apiKeys: GatewayApiKey[];
  onCreateKey: (name: string) => Promise<void>;
  onDeleteKey: (id: string) => Promise<void>;
}

export const ApiKeysView: React.FC<ApiKeysViewProps> = ({
  apiKeys,
  onCreateKey,
  onDeleteKey,
}) => {
  const [newKeyName, setNewKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [activeSnippetTab, setActiveSnippetTab] = useState<'curl' | 'python' | 'node'>('curl');

  const [selectedBaseUrl, setSelectedBaseUrl] = useState<'test' | 'apinex'>('test');
  const targetBaseUrl = selectedBaseUrl === 'test' ? 'https://test.native1api.com/v1' : 'https://api.apinex.bond/v1';
  const sampleKey = apiKeys[0]?.key || 'sk-your-generated-key-here';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setCreating(true);
    try {
      await onCreateKey(newKeyName.trim());
      setNewKeyName('');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const curlSnippet = `curl ${targetBaseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${sampleKey}" \\
  -d '{
    "model": "gpt-4o",
    "messages": [
      {"role": "user", "content": "Hello via Native1API middleman!"}
    ]
  }'`;

  const pythonSnippet = `import openai

client = openai.OpenAI(
    base_url="${targetBaseUrl}",
    api_key="${sampleKey}"
)

response = client.chat.completions.create(
    model="gpt-4o",
    messages=[
        {"role": "user", "content": "Hello from Python SDK!"}
    ]
)

print(response.choices[0].message.content)`;

  const nodeSnippet = `import OpenAI from 'openai';

const openai = new OpenAI({
  baseURL: '${targetBaseUrl}',
  apiKey: '${sampleKey}',
});

async function run() {
  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: 'Testing Native1API Gateway' }],
  });
  console.log(completion.choices[0].message.content);
}

run();`;

  return (
    <div className="space-y-6">
      {/* API Keys Management */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-5">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-indigo-400" />
              Gateway API Keys
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Issue API keys for OpenAI-compatible client libraries (Python, Node.js, LangChain, cURL).
            </p>
          </div>

          {/* Create Key Form */}
          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key label (e.g. Test Client)..."
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-52"
            />
            <button
              type="submit"
              disabled={creating || !newKeyName.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Key</span>
            </button>
          </form>
        </div>

        {/* Keys Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-3 font-semibold">Name / Label</th>
                <th className="pb-3 font-semibold">API Key Token</th>
                <th className="pb-3 font-semibold">Created</th>
                <th className="pb-3 font-semibold">Requests</th>
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {apiKeys.map((key) => (
                <tr key={key.id} className="hover:bg-slate-800/30 transition">
                  <td className="py-3 text-white font-sans font-medium">{key.name}</td>
                  <td className="py-3 text-slate-300">
                    <div className="flex items-center gap-2">
                      <span className="font-mono bg-slate-950 px-2 py-1 rounded border border-slate-800">
                        {key.key.slice(0, 14)}...{key.key.slice(-4)}
                      </span>
                      <button
                        onClick={() => handleCopy(key.key, key.id)}
                        className="text-slate-400 hover:text-white transition"
                        title="Copy API Key"
                      >
                        {copiedKeyId === key.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="py-3 text-slate-400">
                    {new Date(key.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 text-slate-300">{key.usageCount}</td>
                  <td className="py-3">
                    <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      Active
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => onDeleteKey(key.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition"
                      title="Revoke Key"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Code Integration Snippets */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Code2 className="w-5 h-5 text-cyan-400" />
              Integration Code Snippets
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Plug your Native1API Smart Router endpoint directly into existing codebases.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Endpoint Target Toggle */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-mono">
              <button
                type="button"
                onClick={() => setSelectedBaseUrl('test')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  selectedBaseUrl === 'test' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                test.native1api.com/v1
              </button>
              <button
                type="button"
                onClick={() => setSelectedBaseUrl('apinex')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  selectedBaseUrl === 'apinex' ? 'bg-cyan-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                api.apinex.bond/v1
              </button>
            </div>

            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setActiveSnippetTab('curl')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                  activeSnippetTab === 'curl' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
              cURL
            </button>
            <button
              onClick={() => setActiveSnippetTab('python')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                activeSnippetTab === 'python' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Python
            </button>
            <button
              onClick={() => setActiveSnippetTab('node')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                activeSnippetTab === 'node' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Node.js / TS
            </button>
          </div>
         </div>
        </div>

        {/* Code Block */}
        <div className="relative bg-slate-950 rounded-xl p-4 border border-slate-800/80 font-mono text-xs text-slate-200 overflow-x-auto">
          <button
            onClick={() => {
              const code =
                activeSnippetTab === 'curl'
                  ? curlSnippet
                  : activeSnippetTab === 'python'
                  ? pythonSnippet
                  : nodeSnippet;
              handleCopy(code, 'snippet');
            }}
            className="absolute right-3 top-3 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] transition flex items-center gap-1 border border-slate-700"
          >
            {copiedKeyId === 'snippet' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
          <pre className="pr-20">
            {activeSnippetTab === 'curl' && curlSnippet}
            {activeSnippetTab === 'python' && pythonSnippet}
            {activeSnippetTab === 'node' && nodeSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
};
