/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState, useMemo } from 'react';
import { Drug } from '../types';
import { Plus, Trash2, ArrowBigRightDash, RefreshCw, Layers } from 'lucide-react';

interface DrugControlsProps {
  drugs: Drug[];
  onDoseBolus: (id: string) => void;
  onSetInfusion: (id: string, rate: number) => void;
  onResetDrug: (id: string) => void;
  onResetAll: () => void;
}

export default function DrugControls({
  drugs,
  onDoseBolus,
  onSetInfusion,
  onResetDrug,
  onResetAll,
}: DrugControlsProps) {
  const [selectedDrugId, setSelectedDrugId] = useState<string>('epinephrine');
  const pkCanvasRef = useRef<HTMLCanvasElement>(null);
  
  // Rolling queue of historical values for the multi-line pharmacokinetic graph
  // Each entry stores { time: number, concentrations: { [id: string]: number } }
  const historyRef = useRef<Array<{ epinephrine: number; metoprolol: number; flecainide: number; amiodarone: number; verapamil: number; digoxin: number }>>([]);

  const activeDrug = useMemo(() => {
    return drugs.find(d => d.id === selectedDrugId) || drugs[0];
  }, [drugs, selectedDrugId]);

  // Periodically record drug concentrations for plotting
  useEffect(() => {
    const recordInterval = setInterval(() => {
      const snap = {
        epinephrine: drugs.find(d => d.id === 'epinephrine')?.concentration || 0,
        metoprolol: drugs.find(d => d.id === 'metoprolol')?.concentration || 0,
        flecainide: drugs.find(d => d.id === 'flecainide')?.concentration || 0,
        amiodarone: drugs.find(d => d.id === 'amiodarone')?.concentration || 0,
        verapamil: drugs.find(d => d.id === 'verapamil')?.concentration || 0,
        digoxin: drugs.find(d => d.id === 'digoxin')?.concentration || 0,
      };

      historyRef.current.push(snap);
      if (historyRef.current.length > 150) {
        historyRef.current.shift(); // keep last 150 records
      }
    }, 150); // capture a point every 150ms

    return () => clearInterval(recordInterval);
  }, [drugs]);

  // Redraw PK Chart
  useEffect(() => {
    const canvas = pkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    // Clear chart canvas
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);

    // Draw background horizontal reference line girds
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25); ctx.lineTo(w, h * 0.25);
    ctx.moveTo(0, h * 0.5);  ctx.lineTo(w, h * 0.5);
    ctx.moveTo(0, h * 0.75); ctx.lineTo(w, h * 0.75);
    ctx.stroke();

    // Chart margins
    const marginL = 5;
    const marginR = 5;
    const chartW = w - marginL - marginR;
    const maxVal = 10.0; // max expected therapeutic/toxic level coordinate

    // Draw active curves
    const data = historyRef.current;
    if (data.length < 2) return;

    // Plot for each drug
    drugs.forEach(drug => {
      ctx.beginPath();
      ctx.strokeStyle = drug.color;
      ctx.lineWidth = 2.0;

      let hasDraw = false;
      
      data.forEach((snapshot, index) => {
        const val = (snapshot as any)[drug.id] || 0;
        const x = marginL + (index / (data.length - 1)) * chartW;
        
        // Scale values (0 is bottom, maxVal matches top)
        const y = h - (val / maxVal) * (h - 10) - 4;

        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        hasDraw = true;
      });

      if (hasDraw) {
        ctx.stroke();
        
        // Add subtle shaded fill under curve for the currently selected drug
        if (drug.id === selectedDrugId) {
          ctx.lineTo(marginL + chartW, h);
          ctx.lineTo(marginL, h);
          ctx.fillStyle = `${drug.color}15`; // hex color with 15 opacity
          ctx.fill();
        }
      }
    });

    // Label current levels on right margin of graph safely
    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.fillText('10.0 U', marginL, 12);
    ctx.fillText('0.0 U', marginL, h - 5);
  }, [drugs, selectedDrugId]);

  return (
    <div id="drug-controls-card" className="bg-[#0b0f19] border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col h-full">
      
      {/* Title */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4.5 h-4.5 text-blue-400" />
          <h3 className="text-sm font-semibold text-slate-100 tracking-tight">CLINICAL INFUSION COMMAND</h3>
        </div>
        <button
          id="flush-drips-btn"
          onClick={onResetAll}
          className="text-[10px] font-semibold text-slate-400 hover:text-red-400 font-mono tracking-widest uppercase transition-colors hover:bg-slate-950 px-2 py-1 rounded border border-slate-800 flex items-center gap-1 active:translate-y-px"
        >
          <Trash2 className="w-3 h-3" />
          Flush All Drips
        </button>
      </div>

      {/* Grid: Drug selection pills */}
      <div className="grid grid-cols-3 gap-1.5 mb-4 p-1 bg-slate-950/80 rounded-lg">
        {drugs.map(d => {
          const isSel = d.id === selectedDrugId;
          const isAct = d.concentration > 0.05;
          return (
            <button
              key={d.id}
              onClick={() => setSelectedDrugId(d.id)}
              className={`py-2 px-1 rounded-md text-center flex flex-col items-center justify-center transition-all ${
                isSel
                  ? 'bg-slate-900 border border-slate-800 shadow shadow-slate-950 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/40 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="text-xs font-semibold tracking-tight leading-none">{d.name}</span>
              </div>
              
              {/* Active level label */}
              <span className={`text-[9px] font-mono mt-1 ${isAct ? 'text-emerald-400 font-medium' : 'text-slate-600'}`}>
                {isAct ? `${d.concentration.toFixed(2)}` : '0.00'} U
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Drug Administration Controls Area */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 flex-grow">
        
        {/* Left Side: Drug Bio & Metrics */}
        <div className="md:col-span-5 flex flex-col bg-slate-950 rounded-lg p-3.5 border border-slate-900 justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold font-mono tracking-wide px-1.5 py-0.5 rounded uppercase" style={{ color: activeDrug.color, backgroundColor: `${activeDrug.color}15` }}>
                {activeDrug.class}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">T1/2: {activeDrug.halfLife}s</span>
            </div>
            
            <h4 id="selected-drug-title" className="text-sm font-semibold text-slate-100 mt-2.5">
              {activeDrug.name}
            </h4>
            
            <p className="text-[11px] text-slate-300 font-sans leading-relaxed mt-1.5">
              <strong className="text-slate-400 font-normal">Action: </strong>{activeDrug.mechanism}
            </p>

            <p className="text-[11px] text-slate-400 font-normal leading-relaxed mt-2 italic">
              {activeDrug.info}
            </p>
          </div>

          <div className="border-t border-slate-900 mt-3 pt-3 flex flex-wrap gap-2">
            <button
              id={`reset-${activeDrug.id}`}
              onClick={() => onResetDrug(activeDrug.id)}
              disabled={activeDrug.concentration === 0 && activeDrug.infusionRate === 0}
              className="text-[10px] font-bold text-slate-400 hover:text-red-400 px-2 py-1 bg-slate-900 hover:bg-slate-950 border border-slate-800 disabled:opacity-30 disabled:pointer-events-none rounded transition-colors uppercase font-mono flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear this drug
            </button>
          </div>
        </div>

        {/* Right Side: Active Syringe and Continuous Drip Adjustments */}
        <div className="md:col-span-7 flex flex-col justify-between">
          
          <div className="space-y-4">
            
            {/* 1. IV Bolus Dose */}
            <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60 flex items-center justify-between gap-3">
              <div>
                <h5 className="text-[11px] font-bold text-slate-300 font-sans uppercase tracking-wider">IV Bolus Dose</h5>
                <p className="text-[10px] text-slate-500 font-sans mt-0.5">Administers a rapid plasma spike</p>
              </div>
              <button
                id={`bolus-${activeDrug.id}`}
                onClick={() => onDoseBolus(activeDrug.id)}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-850 text-white rounded font-mono font-semibold text-xs border border-slate-700/80 hover:border-slate-600 cursor-pointer shadow flex items-center gap-1.5 active:translate-y-px transition-all shrink-0 hover:text-emerald-400"
              >
                <Plus className="w-3.5 h-3.5" />
                Inject {activeDrug.bolusSize} {activeDrug.unit} Bolus
              </button>
            </div>

            {/* 2. Continuous Infusion Drip Slider */}
            <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div>
                  <h5 className="text-[11px] font-bold text-slate-300 font-sans uppercase tracking-wider">Continuous Infusion (IV drip)</h5>
                  <p className="text-[10px] text-slate-500 font-sans mt-0.5">Infuses continuously to establish a steady-state level</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono font-bold text-emerald-400">{activeDrug.infusionRate.toFixed(1)}</span>
                  <span className="text-[10px] text-slate-500 pl-0.5 font-mono">U/min</span>
                </div>
              </div>

              <div className="flex items-center gap-3 mt-1.5">
                <input
                  id={`infusion-${activeDrug.id}`}
                  type="range"
                  min="0"
                  max="6.0"
                  step="0.2"
                  value={activeDrug.infusionRate}
                  onChange={(e) => onSetInfusion(activeDrug.id, parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
              </div>
            </div>

          </div>

          {/* Real-time PK graphing channel line canvas */}
          <div className="mt-4">
            <h5 className="text-[9.5px] font-mono tracking-widest text-slate-400 uppercase mb-1.5 flex items-center justify-between">
              <span>Pharmacokinetic timeline (Level vs Time)</span>
              <span className="text-[8.5px] text-slate-500 font-sans">Click drugs above to toggle fills</span>
            </h5>
            <div className="relative border border-slate-900 rounded-lg overflow-hidden bg-slate-950 min-h-[70px] h-[70px]">
              <canvas ref={pkCanvasRef} className="w-full h-full block" />
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
