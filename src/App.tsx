/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import { ControlMode, Receptors, Drug, EKGMetrics } from './types';
import { INITIAL_DRUGS, mapDrugsToReceptors } from './utils/drugs';
import EKGMonitor from './components/EKGMonitor';
import DrugControls from './components/DrugControls';
import ReceptorControls from './components/ReceptorControls';
import { Heart, Activity, BookOpen, Layers, ShieldCheck, HelpCircle, RotateCcw } from 'lucide-react';

const DEFAULT_RECEPTORS: Receptors = {
  beta1: 1.0,
  muscarinic: 1.0,
  sodium: 1.0,
  potassium: 1.0,
  calcium: 1.0,
  nak_atpase: 1.0,
};

export default function App() {
  const [controlMode, setControlMode] = useState<ControlMode>(ControlMode.CLINICAL_DRUGS);
  const [drugs, setDrugs] = useState<Drug[]>(INITIAL_DRUGS);
  const [receptors, setReceptors] = useState<Receptors>(DEFAULT_RECEPTORS);
  const [isMuted, setIsMuted] = useState<boolean>(true); // Muted by default to prevent sudden page sound on load
  const [isTorsadesActive, setIsTorsadesActive] = useState<boolean>(false);
  const [currentMetrics, setCurrentMetrics] = useState<EKGMetrics | null>(null);

  // Pharmacokinetics Simulation Ticker (runs at 10Hz to update concentrations and decay states smoothly)
  useEffect(() => {
    const tickIntervalSec = 0.1; // 100ms
    const interval = setInterval(() => {
      setDrugs((prevDrugs) => {
        let changed = false;
        const updatedDrugs = prevDrugs.map((drug) => {
          if (drug.concentration === 0 && drug.infusionRate === 0) {
            return drug;
          }

          // Elimination rate constant: Ke = ln(2) / halfLife
          const ke = Math.log(2) / drug.halfLife;
          
          // Continuous infusion rate increases plasma levels
          // We apply an efficiency scaling vector so steady state ranges smoothly
          const infusionContribution = drug.infusionRate * 0.42;

          // Discretized compartment differential equation solver
          let nextConcentration = drug.concentration + (infusionContribution - ke * drug.concentration) * tickIntervalSec;
          
          if (nextConcentration < 0.001) nextConcentration = 0;
          if (nextConcentration > 12.0) nextConcentration = 12.0;

          if (Math.abs(nextConcentration - drug.concentration) > 0.0001) {
            changed = true;
            return {
              ...drug,
              concentration: nextConcentration,
            };
          }
          return drug;
        });

        return changed ? updatedDrugs : prevDrugs;
      });
    }, 100);

    return () => clearInterval(interval);
  }, []);

  // Whenever drugs concentration updates, map them to cellular receptors (if in Clinical Drugs mode)
  useEffect(() => {
    if (controlMode === ControlMode.CLINICAL_DRUGS) {
      const activeReceptors = mapDrugsToReceptors(drugs);
      setReceptors(activeReceptors);
    }
  }, [drugs, controlMode]);

  // Handle IV Bolus trigger
  const handleDoseBolus = useCallback((drugId: string) => {
    if (isTorsadesActive) return; // heart is in flutter, cannot accept bolus effects until shocked
    setDrugs((prevDrugs) =>
      prevDrugs.map((drug) => {
        if (drug.id === drugId) {
          const nextConc = Math.min(12.0, drug.concentration + drug.bolusSize);
          return {
            ...drug,
            concentration: nextConc,
          };
        }
        return drug;
      })
    );
  }, [isTorsadesActive]);

  // Handle Continuous Infusion Drip Adjustments
  const handleSetInfusion = useCallback((drugId: string, rate: number) => {
    setDrugs((prevDrugs) =>
      prevDrugs.map((drug) => {
        if (drug.id === drugId) {
          return {
            ...drug,
            infusionRate: rate,
          };
        }
        return drug;
      })
    );
  }, []);

  // Clear single drug levels and set drip rate to zero
  const handleResetDrug = useCallback((drugId: string) => {
    setDrugs((prevDrugs) =>
      prevDrugs.map((drug) => {
        if (drug.id === drugId) {
          return {
            ...drug,
            concentration: 0.0,
            infusionRate: 0.0,
          };
        }
        return drug;
      })
    );
  }, []);

  // Reset all drip rates and flush current medication plasma levels
  const handleResetAll = useCallback(() => {
    setDrugs((prevDrugs) =>
      prevDrugs.map((drug) => ({
        ...drug,
        concentration: 0.0,
        infusionRate: 0.0,
      }))
    );
    setIsTorsadesActive(false);
  }, []);

  // Handle manual receptor level manipulation overrides
  const handleChangeReceptor = useCallback((key: keyof Receptors, value: number) => {
    setReceptors((prev) => ({
      ...prev,
      [key]: value,
    }));
  }, []);

  // Reset manual receptors overrides to normal (1.0)
  const handleResetReceptors = useCallback(() => {
    setReceptors(DEFAULT_RECEPTORS);
    setIsTorsadesActive(false);
  }, []);

  // Defibrillate heart (terminates Ventricular Tachycardia or Torsades and resets lines)
  const handleDefibrillate = useCallback(() => {
    setIsTorsadesActive(false);
    // Flush proarrhythmic settings to prevent immediate re-trigger
    handleResetAll();
    handleResetReceptors();
  }, [handleResetAll, handleResetReceptors]);

  // Set metrics for rendering diagnosis panels
  const handleSetMetrics = useCallback((metrics: EKGMetrics) => {
    setCurrentMetrics(metrics);
  }, []);

  // Handle active control-mode toggling (Clinical Mode vs Direct Receptor Manipulation)
  const handleToggleManualMode = useCallback((isManual: boolean) => {
    if (isManual) {
      setControlMode(ControlMode.MANUAL_RECEPTORS);
    } else {
      setControlMode(ControlMode.CLINICAL_DRUGS);
      // Synchronize current drug levels to receptors upon return
      const activeReceptors = mapDrugsToReceptors(drugs);
      setReceptors(activeReceptors);
    }
  }, [drugs]);

  return (
    <div className="min-h-screen bg-[#070a13] text-slate-100 flex flex-col font-sans">
      
      {/* Clinician Interface Toolbar */}
      <header className="border-b border-slate-800/80 bg-[#0b0f19]/80 backdrop-blur sticky top-0 z-50 px-4 md:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-tr from-emerald-600 to-cyan-500 p-2 rounded-lg text-white shadow shadow-emerald-950/40">
            <Activity className="w-5.5 h-5.5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white uppercase sm:text-base">
              CARDIAC PHARMACOKINETICS WORKSTATION
            </h1>
            <p className="text-[10px] font-mono text-slate-400">GEISEL-EP SCHOOL OF ELECTROPHYSIOLOGY & PHARMACOLOGY</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            id="global-reset-btn"
            onClick={handleDefibrillate}
            className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-850 rounded text-xs text-slate-300 font-semibold uppercase flex items-center gap-1.5 transition-all shadow cursor-pointer"
            title="Reset simulation variables to baseline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Full Reset
          </button>
        </div>
      </header>

      {/* Main Grid Workspace Layout */}
      <main className="flex-grow p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left 8 Columns: Monitor & Controls */}
        <div className="lg:col-span-8 space-y-6 flex flex-col h-full">
          
          {/* EKG Oscilloscope View */}
          <div className="w-full">
            <EKGMonitor
              receptors={receptors}
              isMuted={isMuted}
              onToggleMute={() => setIsMuted(prev => !prev)}
              isTorsadesActive={isTorsadesActive}
              onTriggerTorsades={setIsTorsadesActive}
              onDefibrillate={handleDefibrillate}
              setExtMetrics={handleSetMetrics}
            />
          </div>

          {/* Controls Deck Selector panel */}
          <div className="w-full">
            {controlMode === ControlMode.CLINICAL_DRUGS ? (
              <DrugControls
                drugs={drugs}
                onDoseBolus={handleDoseBolus}
                onSetInfusion={handleSetInfusion}
                onResetDrug={handleResetDrug}
                onResetAll={handleResetAll}
              />
            ) : (
              <ReceptorControls
                receptors={receptors}
                onChangeReceptor={handleChangeReceptor}
                onResetReceptors={handleResetReceptors}
                isManualMode={controlMode === ControlMode.MANUAL_RECEPTORS}
                onToggleManualMode={handleToggleManualMode}
              />
            )}
          </div>

        </div>

        {/* Right 4 Columns: Medical Reference Guide & Stats */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Mode Switch Card inside Sidebar */}
          <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-5 shadow-lg">
            <h3 className="text-xs font-bold tracking-widest text-slate-400 font-mono uppercase mb-3 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              INTEGRATION CHANNEL
            </h3>
            <p className="text-[11px] text-slate-400 leading-normal">
              Toggle commands between clinical dosing kinetics (which calculates real-world drug interactions) and manual receptor overrides (allowing direct cellular alteration).
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                id="sidebar-mode-drug-btn"
                onClick={() => handleToggleManualMode(false)}
                className={`py-2.5 px-3 rounded text-xs font-semibold uppercase font-sans tracking-wide border flex flex-col items-center justify-center transition-colors shadow ${
                  controlMode === ControlMode.CLINICAL_DRUGS
                    ? 'bg-blue-950/40 border-blue-800 text-blue-300'
                    : 'bg-slate-950 border-slate-900 text-slate-500 hover:text-slate-350 hover:border-slate-800'
                }`}
              >
                <span>Clinical</span>
                <span className="text-[8px] font-mono lowercase opacity-60 mt-0.5">Drugs & Kinetics</span>
              </button>
              <button
                id="sidebar-mode-receptor-btn"
                onClick={() => handleToggleManualMode(true)}
                className={`py-2.5 px-3 rounded text-xs font-semibold uppercase font-sans tracking-wide border flex flex-col items-center justify-center transition-colors shadow ${
                  controlMode === ControlMode.MANUAL_RECEPTORS
                    ? 'bg-indigo-950/40 border-indigo-800 text-indigo-300'
                    : 'bg-slate-950 border-slate-900 text-slate-500 hover:text-slate-350 hover:border-slate-800'
                }`}
              >
                <span>Manual</span>
                <span className="text-[8px] font-mono lowercase opacity-60 mt-0.5">Direct Receptor</span>
              </button>
            </div>
          </div>

          {/* Clinical Case Study Playbook */}
          <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col">
            <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3 mb-3">
              <BookOpen className="w-4.5 h-4.5 text-amber-500" />
              <h3 className="text-xs font-bold tracking-widest text-slate-200 font-mono uppercase">
                ELECTROPHYSIOLOGY CHEAT SHEET
              </h3>
            </div>

            <div className="space-y-3 pb-2 max-h-[350px] overflow-y-auto pr-1">
              {/* Epinephrine */}
              <div className="text-xs border-b border-slate-900/50 pb-2.5 last:border-0 last:pb-0">
                <div className="font-semibold text-red-400">Class: Sympathomimetic (Epinephrine)</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">Receptor: β1-Adrenergic Agonist</div>
                <p className="text-[11px] text-slate-300 leading-normal mt-1">
                  Speeds up HR to Sinus Tachycardia (HR &gt; 100), shortens PR interval and QT interval. Broadens R-wave voltage slightly.
                </p>
              </div>

              {/* Class I */}
              <div className="text-xs border-b border-slate-900/50 pb-2.5 last:border-0 last:pb-0">
                <div className="font-semibold text-cyan-400">Class IC: Sodium channel blocker (Flecainide)</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">Receptor: Nav1.5 Blocker</div>
                <p className="text-[11px] text-slate-300 leading-normal mt-1">
                  Slowing ventricular conduction velocity. Under high concentrations, **QRS Duration widens** (normal &lt; 100ms, extends &gt; 120ms), generating broad, slurred complexes.
                </p>
              </div>

              {/* Class II */}
              <div className="text-xs border-b border-slate-900/50 pb-2.5 last:border-0 last:pb-0">
                <div className="font-semibold text-blue-400">Class II: Beta-Blocker (Metoprolol)</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">Receptor: β1-Adrenergic Antagonist</div>
                <p className="text-[11px] text-slate-300 leading-normal mt-1">
                  Induces **Sinus Bradycardia** (HR &lt; 50) and **PR prolongation**. Dampens epinephrine stimulation when co-administered. Extreme levels cause AV block.
                </p>
              </div>

              {/* Class III */}
              <div className="text-xs border-b border-slate-900/50 pb-2.5 last:border-0 last:pb-0">
                <div className="font-semibold text-purple-400">Class III: Potassium channel blocker (Amiodarone)</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">Receptor: hERG Channel Blocker</div>
                <p className="text-[11px] text-slate-300 leading-normal mt-1">
                  Delays cardiac Phase 3 repolarization, causing **PR and QT/QTc interval elongation** (&gt; 500ms). Excessive levels coupled with adrenergic spikes trigger **Torsades de Pointes (Polymorphic VT)**.
                </p>
              </div>

              {/* Class IV */}
              <div className="text-xs border-b border-slate-900/50 pb-2.5 last:border-0 last:pb-0">
                <div className="font-semibold text-yellow-500">Class IV: Calcium Channel Blocker (Verapamil)</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">Receptor: L-type Calcium Channel Blocker</div>
                <p className="text-[11px] text-slate-300 leading-normal mt-1">
                  Slows Pacemakers. Prolongs PR interval. Overdosing results in **AV nodal heart blocks**: Mobitz I Wenckebach, Mobitz II 2:1, or progress into complete **3rd-Degree Heart Block** (P waves dissociate, slow ventricular escape rhythm fires at ~35 bpm).
                </p>
              </div>

              {/* Digoxin */}
              <div className="text-xs">
                <div className="font-semibold text-teal-400">Cardiac Glycoside (Digoxin)</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">Receptor: Na+/K+-ATPase Blocker, Vagomimetic</div>
                <p className="text-[11px] text-slate-300 leading-normal mt-1">
                  Slows HR and elongates PR interval. Creates the iconic **scooped ST-segment depression** ("Salvador Dali mustache") and shortens QT interval. Toxic doses trigger delayed after-depolarizations, prompting **Premature Ventricular Contractions (PVC ectopic beats)** or Monomorphic VT.
                </p>
              </div>
            </div>

            <div className="border-t border-slate-900 mt-3 pt-3 bg-slate-950 p-2.5 rounded border border-slate-900 flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-medium">To clear active rhythms:</span>
              <span className="font-mono text-red-400 font-bold flex items-center gap-1.5 uppercase tracking-wider animate-pulse">
                Click shock/defib buttons
              </span>
            </div>
          </div>

        </div>

      </main>

      {/* Clinical Telemetry Foot-bar */}
      <footer className="mt-auto border-t border-slate-900/90 bg-[#06080e] py-3 text-center text-[10px] font-mono text-slate-500">
        GEISEL-EP CARDIAC TELEMETRY STATION V1.6 | SYSTEM FAULT TOLERANCE: NOMINAL | SECURITY CONSTRAINTS ACTIVE
      </footer>
    </div>
  );
}
