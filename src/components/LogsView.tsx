import React, { useState } from 'react';
import {
  Activity,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle,
  AlertTriangle,
  X,
  FileCode,
  ExternalLink,
} from 'lucide-react';
import type { RequestLog } from '../types';

interface LogsViewProps {
  logs: RequestLog[];
  onClearLogs: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const LogsView: React.FC<LogsViewProps> = ({
  logs,
  onClearLogs,
  onRefresh,
  isRefreshing,
}) => {
  const [filterModality, setFilterModality] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedLog, setSelectedLog] = useState<RequestLog | null>(null);

  const filteredLogs = logs.filter((log) => {
    if (filterModality !== 'all' && log.modality !== filterModality) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        log.endpoint.toLowerCase().includes(term) ||
        log.model.toLowerCase().includes(term) ||
        log.targetUrl.toLowerCase().includes(term) ||
        (log.requestPreview && log.requestPreview.toLowerCase().includes(term))
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        {/* Top Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-5">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-cyan-400" />
              Routing &amp; Token Ledger Logs
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Live audit trail of requests routed through Native1API with 5x cost calculation and token bucket tracking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search model, endpoint..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-44"
              />
            </div>

            {/* Modality Filter */}
            <select
              value={filterModality}
              onChange={(e) => setFilterModality(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Modalities</option>
              <option value="text">Text / Chat</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
              <option value="voice">Voice</option>
              <option value="embedding">Embedding</option>
            </select>

            {/* Refresh */}
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-xl border border-slate-700 transition"
              title="Refresh logs"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Clear */}
            <button
              onClick={onClearLogs}
              disabled={logs.length === 0}
              className="p-1.5 text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-xl transition disabled:opacity-40"
              title="Clear all logs"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Logs Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-3 font-semibold">Time</th>
                <th className="pb-3 font-semibold">Endpoint &amp; Model</th>
                <th className="pb-3 font-semibold">Target Route</th>
                <th className="pb-3 font-semibold">Tokens</th>
                <th className="pb-3 font-semibold">5x Billed</th>
                <th className="pb-3 font-semibold">Bucket</th>
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 font-semibold">Latency</th>
                <th className="pb-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 italic">
                    No requests recorded yet. Send a test query in the Playground!
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const isSuccess = log.statusCode >= 200 && log.statusCode < 300;
                  const formattedTime = new Date(log.timestamp).toLocaleTimeString();
                  return (
                    <tr key={log.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 text-slate-400 whitespace-nowrap">{formattedTime}</td>
                      <td className="py-3">
                        <div className="flex flex-col">
                          <span className="text-white font-semibold">{log.endpoint}</span>
                          <span className="text-[11px] text-indigo-400">{log.model}</span>
                        </div>
                      </td>
                      <td className="py-3 text-slate-400 truncate max-w-[140px]" title={log.targetUrl}>
                        {log.targetUrl.replace('https://', '')}
                      </td>
                      <td className="py-3">
                        <span className="text-slate-300 font-bold">{log.totalTokens}</span>
                        <span className="text-[10px] text-slate-500 block">
                          {log.promptTokens} in / {log.completionTokens} out
                        </span>
                      </td>
                      <td className="py-3 text-amber-400 font-bold">
                        ${Number(log.markedUpCost || 0).toFixed(5)}
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            log.chargedFrom === 'free'
                              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                              : log.chargedFrom === 'paid'
                              ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20'
                              : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                          }`}
                        >
                          {log.chargedFrom}
                        </span>
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            isSuccess ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isSuccess ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          {log.statusCode}
                        </span>
                      </td>
                      <td className="py-3 text-slate-400">{log.latencyMs}ms</td>
                      <td className="py-3">
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-white transition text-[11px]"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-2xl w-full shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileCode className="w-4 h-4 text-indigo-400" />
                Request &amp; Response Inspector
              </h3>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1">
              {/* Summary Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-500 block text-[10px]">Model</span>
                  <span className="text-white font-bold">{selectedLog.model}</span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-500 block text-[10px]">Endpoint</span>
                  <span className="text-cyan-400 font-bold">{selectedLog.endpoint}</span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-500 block text-[10px]">5x Billed Cost</span>
                  <span className="text-amber-400 font-bold">${Number(selectedLog.markedUpCost).toFixed(5)}</span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-500 block text-[10px]">Bucket Charged</span>
                  <span className="text-emerald-400 font-bold capitalize">{selectedLog.chargedFrom}</span>
                </div>
              </div>

              {selectedLog.error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-300">
                  <span className="font-bold block mb-1">Upstream / Router Error</span>
                  {selectedLog.error}
                </div>
              )}

              {/* Request Payload */}
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-1 font-mono">
                  Request Payload Preview
                </span>
                <pre className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap">
                  {selectedLog.requestPreview || 'No payload recorded'}
                </pre>
              </div>

              {/* Response Payload */}
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-1 font-mono">
                  Response Output Preview
                </span>
                <pre className={`p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs overflow-x-auto whitespace-pre-wrap ${selectedLog.statusCode >= 400 ? 'text-rose-300' : 'text-emerald-400'}`}>
                  {selectedLog.responsePreview || 'No response recorded'}
                </pre>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex justify-end mt-4">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
