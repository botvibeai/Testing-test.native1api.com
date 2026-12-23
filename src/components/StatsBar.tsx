import React, { useState } from 'react';
import {
  Coins,
  Sparkles,
  TrendingUp,
  RotateCcw,
  Zap,
  Activity,
  Layers,
} from 'lucide-react';
import type { TokenBalance, RouterConfig } from '../types';

interface StatsBarProps {
  balance: TokenBalance;
  config: RouterConfig;
  onResetBalance: () => void;
  onAdjustBalance: (free: number, paid: number) => void;
}

export const StatsBar: React.FC<StatsBarProps> = ({
  balance,
  config,
  onResetBalance,
  onAdjustBalance,
}) => {
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [freeInput, setFreeInput] = useState(balance.freeTokens);
  const [paidInput, setPaidInput] = useState(balance.paidTokens);

  const freePercentage = Math.max(0, Math.min(100, (balance.freeTokens / (balance.maxFreeTokens || 12000000)) * 100));
  const paidPercentage = Math.max(0, Math.min(100, (balance.paidTokens / (balance.maxPaidTokens || 5000000)) * 100));

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const handleSaveAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    onAdjustBalance(Number(freeInput), Number(paidInput));
    setShowAdjustModal(false);
  };

  return (
    <div className="space-y-4">
      {/* 4 Grid Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Free Token Bucket (12M limit) */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="flex items-center gap-1.5 font-medium text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              Free Token Pool (12M)
            </span>
            <span className="font-mono text-[11px] text-slate-400">{freePercentage.toFixed(1)}% Left</span>
          </div>

          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-2xl font-bold font-mono text-white tracking-tight">
              {formatNumber(balance.freeTokens)}
            </span>
            <span className="text-xs text-slate-500 font-mono">/ 12M</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-2 rounded-full transition-all duration-500"
              style={{ width: `${freePercentage}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 font-mono">
            <span>Used: {formatNumber(balance.freeTokensUsed)}</span>
            <span>Deducted First</span>
          </div>
        </div>

        {/* Card 2: Paid Token Bucket (5M limit) */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="flex items-center gap-1.5 font-medium text-indigo-400">
              <Coins className="w-3.5 h-3.5" />
              Paid Token Pool (5M)
            </span>
            <span className="font-mono text-[11px] text-slate-400">{paidPercentage.toFixed(1)}% Left</span>
          </div>

          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-2xl font-bold font-mono text-white tracking-tight">
              {formatNumber(balance.paidTokens)}
            </span>
            <span className="text-xs text-slate-500 font-mono">/ 5M</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-indigo-500 to-cyan-400 h-2 rounded-full transition-all duration-500"
              style={{ width: `${paidPercentage}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 font-mono">
            <span>Used: {formatNumber(balance.paidTokensUsed)}</span>
            <span>Secondary Pool</span>
          </div>
        </div>

        {/* Card 3: 5x Pricing Ledger */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="flex items-center gap-1.5 font-medium text-amber-400">
              <TrendingUp className="w-3.5 h-3.5" />
              5x Pricing Ledger
            </span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 font-mono text-[10px] font-bold">
              {config.markupMultiplier}x Multiplier
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-2xl font-bold font-mono text-amber-300 tracking-tight">
              ${balance.markedUpCostTotal.toFixed(4)}
            </span>
            <span className="text-xs text-slate-400">billed</span>
          </div>

          <div className="text-[11px] text-slate-400 font-mono mt-1 flex items-center justify-between">
            <span>Apinex Base: ${balance.baseCostTotal.toFixed(4)}</span>
            <span className="text-emerald-400 font-semibold">
              +${(balance.markedUpCostTotal - balance.baseCostTotal).toFixed(4)} profit
            </span>
          </div>

          <div className="mt-2 text-[10px] text-slate-500">
            Applied over all Text, Image, Video, and Voice
          </div>
        </div>

        {/* Card 4: Routing & Total Volume */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span className="flex items-center gap-1.5 font-medium text-cyan-400">
                <Activity className="w-3.5 h-3.5" />
                Total Routed Volume
              </span>
              <button
                onClick={() => {
                  setFreeInput(balance.freeTokens);
                  setPaidInput(balance.paidTokens);
                  setShowAdjustModal(true);
                }}
                className="text-xs text-indigo-400 hover:text-indigo-300 transition underline underline-offset-2"
              >
                Adjust
              </button>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-white tracking-tight">
                {formatNumber(balance.totalTokensUsed)}
              </span>
              <span className="text-xs text-slate-400">tokens</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-800/80 mt-2">
            <button
              onClick={onResetBalance}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-400 transition"
              title="Reset Free (12M) & Paid (5M) Token Buckets"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Buckets</span>
            </button>
            <span className="text-[10px] font-mono text-slate-500">
              Paywall: {config.paywallBypassEnabled ? 'BYPASSING' : 'ENFORCING'}
            </span>
          </div>
        </div>
      </div>

      {/* Token Adjust Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Adjust Token Buckets</h3>
            <p className="text-xs text-slate-400 mb-4">
              Set custom token balances for test routing.
            </p>

            <form onSubmit={handleSaveAdjust} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-emerald-400 mb-1">
                  Free Tokens Bucket (Default: 12,000,000)
                </label>
                <input
                  type="number"
                  value={freeInput}
                  onChange={(e) => setFreeInput(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-indigo-400 mb-1">
                  Paid Tokens Bucket (Default: 5,000,000)
                </label>
                <input
                  type="number"
                  value={paidInput}
                  onChange={(e) => setPaidInput(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-sm"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdjustModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
