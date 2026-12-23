import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  FileText,
  Image as ImageIcon,
  Video,
  Mic,
  TrendingUp,
  Save,
  CheckCircle2,
} from 'lucide-react';
import type { ModalityPricing, RouterConfig } from '../types';

interface PricingTableProps {
  pricing: ModalityPricing[];
  config: RouterConfig;
  onUpdatePricing: (pricing: ModalityPricing[]) => Promise<void>;
}

export const PricingTable: React.FC<PricingTableProps> = ({
  pricing,
  config,
  onUpdatePricing,
}) => {
  const [items, setItems] = useState<ModalityPricing[]>([...pricing]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setItems([...pricing]);
  }, [pricing]);

  const getIcon = (modality: string) => {
    switch (modality) {
      case 'text':
        return <FileText className="w-4 h-4 text-indigo-400" />;
      case 'image':
        return <ImageIcon className="w-4 h-4 text-cyan-400" />;
      case 'video':
        return <Video className="w-4 h-4 text-purple-400" />;
      case 'voice':
        return <Mic className="w-4 h-4 text-emerald-400" />;
      default:
        return <DollarSign className="w-4 h-4 text-slate-400" />;
    }
  };

  const handleBasePriceChange = (index: number, newBase: number) => {
    const updated = [...items];
    updated[index].basePrice = newBase;
    updated[index].calculatedPrice = newBase * (config.markupMultiplier || 5.0);
    setItems(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await onUpdatePricing(items);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-amber-400" />
                5x Markup Pricing Engine
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                Active Multiplier: {config.markupMultiplier}x
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              All requests routed to Native1API apply a 5x price markup over apinex.bond upstream rates across text, image, video, and voice.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {saved && (
              <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Rates Saved
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 transition flex items-center gap-1.5 shadow-md shadow-indigo-600/20"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Rates'}</span>
            </button>
          </div>
        </div>

        {/* Pricing Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="pb-3 font-semibold">Modality</th>
                <th className="pb-3 font-semibold">Billing Unit</th>
                <th className="pb-3 font-semibold">Apinex.bond Base Price</th>
                <th className="pb-3 font-semibold">Native1API Markup</th>
                <th className="pb-3 font-semibold">Final Marked-Up Price (5x)</th>
                <th className="pb-3 font-semibold">Net Markup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {items.map((item, index) => {
                const finalPrice = item.basePrice * (config.markupMultiplier || 5.0);
                const margin = finalPrice - item.basePrice;
                return (
                  <tr key={item.modality} className="hover:bg-slate-800/30 transition">
                    <td className="py-3.5 flex items-center gap-2 text-white font-sans font-medium">
                      {getIcon(item.modality)}
                      <span className="capitalize">{item.name}</span>
                    </td>
                    <td className="py-3.5 text-slate-400">{item.unit}</td>
                    <td className="py-3.5">
                      <div className="flex items-center gap-1">
                        <span className="text-slate-500">$</span>
                        <input
                          type="number"
                          step="0.001"
                          value={item.basePrice}
                          onChange={(e) => handleBasePriceChange(index, parseFloat(e.target.value) || 0)}
                          className="w-24 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </td>
                    <td className="py-3.5">
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 font-bold border border-amber-500/20">
                        {config.markupMultiplier}x
                      </span>
                    </td>
                    <td className="py-3.5 text-amber-400 font-bold text-sm">
                      ${finalPrice.toFixed(4)}
                    </td>
                    <td className="py-3.5 text-emerald-400 font-semibold">
                      +${margin.toFixed(4)} (+400%)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Informational Callout */}
        <div className="mt-6 p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>
              Real-time cost ledger automatically computes upstream Apinex baseline vs Native1API 5x customer bill for each API call.
            </span>
          </div>
          <span className="font-mono text-slate-500">APInexGate Rule Parity</span>
        </div>
      </div>
    </div>
  );
};
