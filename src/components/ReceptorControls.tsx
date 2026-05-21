/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Receptors } from '../types';
import { Sliders, HelpCircle, Activity, ShieldAlert } from 'lucide-react';

interface ReceptorControlsProps {
  receptors: Receptors;
  onChangeReceptor: (key: keyof Receptors, value: number) => void;
  onResetReceptors: () => void;
  isManualMode: boolean;
  onToggleManualMode: (manual: boolean) => void;
}

export default function ReceptorControls({
  receptors,
  onChangeReceptor,
  onResetReceptors,
  isManualMode,
  onToggleManualMode,
}: ReceptorControlsProps) {

  // Receptor static information for clinical correlation education
  const receptorCards = [
    {
      key: 'beta1' as keyof Receptors,
      name: 'Beta-1 Adrenergic Receptor (β1-GPCR)',
      normal: 1.0,
      min: 0.1,
      max: 3.0,
      step: 0.1,
      desc: 'Activated by Epinephrine. Blocked by Metoprolol.',
      effectUp: 'Up: Markedly increases Heart Rate (Tachycardia), shortens PR/QT, increases voltage.',
      effectDown: 'Down: Bradycardia, conduction delays, depresses autonomic pacemaker drive.',
      color: 'accent-red-500',
    },
    {
      key: 'muscarinic' as keyof Receptors,
      name: 'Muscarinic Acetylcholine Receptor (M2-GPCR)',
      normal: 1.0,
      min: 0.1,
      max: 3.0,
      step: 0.1,
      desc: 'Vagal parasympathetic tone. Boosted by Digoxin.',
      effectUp: 'Up: Slows pacemaker firing rate, prolongs AV nodal PR transmission delay.',
      effectDown: 'Down: Enhances AV node conduction speeds, increases default heart rate.',
      color: 'accent-teal-500',
    },
    {
      key: 'sodium' as keyof Receptors,
      name: 'Fast Sodium Channel (Nav1.5 / INa)',
      normal: 1.0,
      min: 0.25,
      max: 1.5,
      step: 0.05,
      desc: 'Controls Phase 0 depolarization. Inhibited by Flecainide.',
      effectUp: 'Up: Rapid depolarization, slightly decreases QRS complex width.',
      effectDown: 'Down: Drastically widens/slurs the QRS complex (slowing of intra-ventricular transit).',
      color: 'accent-cyan-500',
    },
    {
      key: 'potassium' as keyof Receptors,
      name: 'Potassium hERG / IKr Repolarization Current',
      normal: 1.0,
      min: 0.22,
      max: 1.5,
      step: 0.05,
      desc: 'Controls Phase 3 repolarization. Blocked by Amiodarone.',
      effectUp: 'Up: Accelerates repolarization, shortening the QT interval.',
      effectDown: 'Down: Pronounced QT/QTc interval elongation. Extreme block leads to Torsades de Pointes.',
      color: 'accent-purple-500',
    },
    {
      key: 'calcium' as keyof Receptors,
      name: 'L-Type Voltage-Gated Calcium Channel (ICa,L)',
      normal: 1.0,
      min: 0.22,
      max: 1.5,
      step: 0.05,
      desc: 'Mediates SA/AV nodal depolarization. Blocked by Verapamil.',
      effectUp: 'Up: Speeds sinus firing rate, shortens AV delay (PR).',
      effectDown: 'Down: Induces progressive AV block (1st, 2nd, or complete 3rd degree block dissociated).',
      color: 'accent-yellow-500',
    },
    {
      key: 'nak_atpase' as keyof Receptors,
      name: 'Sodium-Potassium ATPase Active Pump',
      normal: 1.0,
      min: 0.1,
      max: 1.5,
      step: 0.05,
      desc: 'Maintains electrochemical concentration gradient. Inhibited by Digoxin.',
      effectUp: 'Up: Hyper-polarizing baseline support.',
      effectDown: 'Down: Triggers classic sagging ST depression and shortened QT. Toxic blockade initiates ectopic PVCs/VT.',
      color: 'accent-emerald-500',
    },
  ];

  return (
    <div id="receptor-controls-card" className="bg-[#0b0f19] border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col h-full">
      {/* Title block */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4.5 h-4.5 text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-100 tracking-tight">CELLULAR ELECTROPHYSIOLOGIC OVERRIDES</h3>
        </div>
        
        <div className="flex items-center gap-2 bg-slate-950 p-1 rounded-lg border border-slate-900">
          <button
            id="drug-mode-btn"
            onClick={() => onToggleManualMode(false)}
            className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${!isManualMode ? 'bg-[#1b254a] text-blue-300' : 'text-slate-500 hover:text-slate-350 hover:bg-slate-900/40'}`}
          >
            Drug Mode
          </button>
          <button
            id="manual-mode-btn"
            onClick={() => onToggleManualMode(true)}
            className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${isManualMode ? 'bg-[#1b254a] text-blue-300' : 'text-slate-500 hover:text-slate-350 hover:bg-slate-900/40'}`}
          >
            Manual Receptor Overrides
          </button>
        </div>
      </div>

      {/* Manual Mode Warnings */}
      {!isManualMode ? (
        <div className="bg-blue-950/20 border border-blue-900/30 rounded-lg p-3.5 mb-4 text-xs text-blue-300 flex items-start gap-2.5">
          <HelpCircle className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold leading-relaxed">System connected to Drug Kinetics</p>
            <p className="text-slate-400 leading-normal mt-0.5">Cellular occupancy is computed dynamically as drug infusions rise and metabolize over time. Direct overrides are locked.</p>
          </div>
        </div>
      ) : (
        <div className="bg-amber-950/20 border border-amber-900/40 rounded-lg p-3.5 mb-4 text-xs text-amber-300 flex items-start gap-2.5 justify-between">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-400 mt-0.5 shrink-0 animate-pulse" />
            <div>
              <p className="font-semibold leading-relaxed">Direct Cellular Receptor Override Active</p>
              <p className="text-slate-400 leading-normal mt-0.5">You have bypassed pharmacology. Drag sliders directly to mutate underlying physiological currents and trigger micro-cellular arrhythmia kinetics!</p>
            </div>
          </div>
          <button
            id="reset-overrides-btn"
            onClick={onResetReceptors}
            className="text-[10px] bg-slate-900 hover:bg-slate-850 py-1 px-2 border border-slate-800 hover:border-slate-700 text-slate-300 rounded font-mono font-medium shrink-0 active:translate-y-px transition-all"
          >
            Reset Targets (1.0)
          </button>
        </div>
      )}

      {/* Receptors Sliders Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-grow">
        {receptorCards.map(rc => {
          const val = receptors[rc.key];
          const isOverridden = isManualMode && val !== rc.normal;
          
          return (
            <div
              key={rc.key}
              className={`p-3.5 rounded-lg border transition-all ${
                !isManualMode
                  ? 'bg-slate-950/40 border-slate-900 opacity-60 pointer-events-none'
                  : isOverridden
                  ? 'bg-[#0f1524] border-indigo-900/80'
                  : 'bg-slate-950/80 border-slate-900 hover:border-slate-850'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-slate-300 font-sans tracking-wide leading-none">{rc.name}</span>
                <div className="flex items-center gap-1.5 font-mono text-xs">
                  <span className={`font-bold ${isOverridden ? 'text-indigo-400' : 'text-slate-500'}`}>
                    {val.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-600">/ {rc.normal.toFixed(1)}</span>
                </div>
              </div>

              {/* Slider element */}
              <input
                id={`receptor-slider-${rc.key}`}
                type="range"
                min={rc.min}
                max={rc.max}
                step={rc.step}
                value={val}
                disabled={!isManualMode}
                onChange={(e) => onChangeReceptor(rc.key, parseFloat(e.target.value))}
                className={`w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer ${rc.color} disabled:cursor-not-allowed`}
              />

              {/* Brief descriptions of receptor currents */}
              <p className="text-[10px] text-slate-500 font-sans leading-normal mt-2">{rc.desc}</p>
              
              {/* Detailed electrophysiology descriptors */}
              <div className="mt-1.5 pt-1.5 border-t border-slate-900 text-[9px] font-mono leading-normal text-slate-400 flex flex-col gap-0.5">
                <span className={val > rc.normal + 0.05 ? 'text-indigo-400 font-medium' : ''}>{rc.effectUp}</span>
                <span className={val < rc.normal - 0.05 ? 'text-indigo-400 font-medium' : ''}>{rc.effectDown}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
