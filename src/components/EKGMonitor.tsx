/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState, useMemo } from 'react';
import { EKGMetrics, Receptors } from '../types';
import { calculateEKGVoltage, calculatePhysiology, CardiacTrigger } from '../utils/ekgGenerator';
import { Activity, Heart, Volume2, VolumeX, ShieldAlert, Zap, RefreshCw } from 'lucide-react';

interface EKGMonitorProps {
  receptors: Receptors;
  isMuted: boolean;
  onToggleMute: () => void;
  isTorsadesActive: boolean;
  onTriggerTorsades: (active: boolean) => void;
  onDefibrillate: () => void;
  setExtMetrics: (metrics: EKGMetrics) => void;
}

// Browser Audio context for the heart monitor speaker beeping
let audioCtx: AudioContext | null = null;
function playClinicalBeep(frequency = 920, duration = 0.08, isMuted: boolean) {
  if (isMuted) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
    
    // Low volume click-beep so it's not piercing
    gainNode.gain.setValueAtTime(0.04, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    // Audio context may not be allowed on first load, ignore safely
  }
}

export default function EKGMonitor({
  receptors,
  isMuted,
  onToggleMute,
  isTorsadesActive,
  onTriggerTorsades,
  onDefibrillate,
  setExtMetrics,
}: EKGMonitorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // EKG state variables inside refs for performance in the high frequency animation loop
  const timeRef = useRef<number>(0);
  const sweepIndexRef = useRef<number>(0);
  const bufferRef = useRef<number[]>([]);
  const triggersRef = useRef<CardiacTrigger[]>([]);
  
  // Timing references for physiological triggers
  const lastSinusTriggerTime = useRef<number>(0);
  const lastEscapeTriggerTime = useRef<number>(0);
  const lastEctopicTime = useRef<number>(0);
  const wenckebachCount = useRef<number>(0);
  const beatTimerRef = useRef<number>(0); // for visual flash icon

  const [visualHeartFlash, setVisualHeartFlash] = useState<boolean>(false);
  const [lastDiagnostics, setLastDiagnostics] = useState<EKGMetrics | null>(null);

  // Computes active physiological values
  const metrics = useMemo(() => {
    const calculated = calculatePhysiology(receptors);
    setExtMetrics(calculated);
    return calculated;
  }, [receptors, setExtMetrics]);

  // Sync metrics to state for display panels
  useEffect(() => {
    setLastDiagnostics(metrics);
  }, [metrics]);

  // Adjust size of circular buffer if Canvas re-allocates
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const width = canvas.offsetWidth;
    // Instantiate/fill EKG buffer to matching width
    if (bufferRef.current.length !== width) {
      bufferRef.current = new Array(width).fill(0);
    }
  }, []);

  // Main high-frequency draw cycle
  useEffect(() => {
    let animationId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Check if we need to size the grid matching CSS
    const resizeCanvas = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
      
      if (bufferRef.current.length !== Math.floor(rect.width)) {
        bufferRef.current = new Array(Math.floor(rect.width)).fill(0);
      }
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Dynamic pacemaker trigger logic
    const runSimulationStep = (deltaTime: number) => {
      timeRef.current += deltaTime;
      const now = timeRef.current;
      
      const hr = metrics.heartRate;
      const prSec = metrics.prInterval / 1000;
      const qrsSec = metrics.qrsDuration / 1000;
      const qtSec = metrics.qtInterval / 1000;
      const stDev = metrics.stDeviation;
      const rPeakValue = metrics.rPeakAmp;

      // Class III antiarrhythmics can trigger polymorphic VT (Torsades)
      const isExtQT = metrics.qtcInterval > 505;
      const isHighAdrenergic = receptors.beta1 > 1.35;
      
      if (isExtQT && isHighAdrenergic && !isTorsadesActive) {
        // Randomly trigger Torsades if highly unstable!
        if (Math.random() < 0.003) {
          onTriggerTorsades(true);
        }
      }

      if (isTorsadesActive) {
        // Run Torsades rhythm at fast pace (no discrete beats)
        // Play irregular flutter speaker pitch occasionally
        if (Math.random() < 0.08) {
          setVisualHeartFlash(v => !v);
          playClinicalBeep(320 + Math.random() * 200, 0.06, isMuted);
        }
      } else {
        // Handle normal, blocked, or ectopic cardiac pacemaking sequences
        const isCompleteBlock = metrics.cardiacRhythm.includes('3rd-Degree');
        const isMobitzI = metrics.cardiacRhythm.includes('Mobitz Type I');
        const isMobitzII = metrics.cardiacRhythm.includes('Mobitz Type II');
        
        // --- 1. SINUS NODE TRIGGER --- (Fires SA impulse / P wave)
        const sinusRR = 60 / hr; // interval in seconds
        if (now - lastSinusTriggerTime.current >= sinusRR) {
          lastSinusTriggerTime.current = now;
          wenckebachCount.current++;
          
          // Trigger P wave event
          const pAmp = 0.12 * (0.4 * receptors.beta1 + 0.6); // epinephrine boots P-wave amp slightly
          triggersRef.current.push({
            id: `p-${now}`,
            type: 'sinus_p',
            time: now,
            pr: prSec,
            qrsWidth: qrsSec / 0.08,
            qt: qtSec,
            stDeviation: stDev,
            tAmp: 0.28,
            pAmp: pAmp
          });

          // Schedule QRS ventricular depolarization if not completely blocked
          if (!isCompleteBlock) {
            let shouldConduct = true;
            let currentPR = prSec;

            if (isMobitzI) {
              const cycleStep = wenckebachCount.current % 4; // 4-beat cycle: 3 conduct, 1 dropped
              if (cycleStep === 3) {
                shouldConduct = false; // "Dropped" beat
              } else {
                // progressive lengthening of P-R interval
                currentPR = prSec + (cycleStep * 0.038);
              }
            } else if (isMobitzII) {
              // 2:1 fixed AV block
              if (wenckebachCount.current % 2 === 0) {
                shouldConduct = false;
              }
            }

            if (shouldConduct) {
              const qrsFireTime = now + currentPR;
              const qrsWidthFactor = qrsSec / 0.08;
              let tAmp = 0.32;
              
              // Digoxin can flatten/invert T-wave
              if (receptors.nak_atpase < 0.6) {
                tAmp = 0.32 * (receptors.nak_atpase - 0.2) / 0.4;
              }

              triggersRef.current.push({
                id: `qrs-${qrsFireTime}`,
                type: 'sinus_qrs',
                time: qrsFireTime,
                pr: currentPR,
                qrsWidth: qrsWidthFactor,
                qt: qtSec,
                stDeviation: stDev,
                tAmp: tAmp,
                pAmp: pAmp
              });

              // Play monitor sound synchronized precisely at R-wave peak
              setTimeout(() => {
                setVisualHeartFlash(true);
                playClinicalBeep(920, 0.07, isMuted);
                setTimeout(() => setVisualHeartFlash(false), 80);
              }, currentPR * 1000 + 26);
            }
          }
        }

        // --- 2. INDEPENDENT VENTRICULAR ESCAPE NODAL TRIGGER (Under 3rd degree block) ---
        if (isCompleteBlock) {
          const escapeHR = 35; // Slow escape rate
          const escapeRR = 60 / escapeHR;
          if (now - lastEscapeTriggerTime.current >= escapeRR) {
            lastEscapeTriggerTime.current = now;
            
            // Trigger escape QRS complex (bizarre, broad, escape pathway)
            const escapeWidthFactor = 1.6; // wide nodal escape QRS
            triggersRef.current.push({
              id: `escape-${now}`,
              type: 'sinus_qrs',
              time: now,
              pr: 0,
              qrsWidth: escapeWidthFactor,
              qt: 0.44, // long repol
              stDeviation: stDev - 0.05,
              tAmp: 0.4, // large escape secondary T-wave
              pAmp: 0
            });

            setVisualHeartFlash(true);
            playClinicalBeep(740, 0.10, isMuted); // deeper escape beep tone
            setTimeout(() => setVisualHeartFlash(false), 100);
          }
        }

        // --- 3. DIGOXIN-INDUCED VENTRICULAR ECTOPICS (PVCs) ---
        // Low Na/K ATPase causes massive calcium load and early after-depolarizations
        if (receptors.nak_atpase < 0.38) {
          // Hazard probability based on toxicity
          const pctChance = (0.38 - receptors.nak_atpase) * 0.06;
          // VT runs vs single PVC
          const thresholdInterval = receptors.nak_atpase < 0.22 ? 0.35 : 1.8; 
          
          if (now - lastEctopicTime.current > thresholdInterval && Math.random() < pctChance) {
            lastEctopicTime.current = now;
            
            triggersRef.current.push({
              id: `pvc-${now}`,
              type: 'ectopic_qrs',
              time: now,
              pr: 0,
              qrsWidth: 2.1,
              qt: 0.45,
              stDeviation: 0,
              tAmp: 0,
              pAmp: 0
            });

            // Delayed beep of deeper pitch for premature PVC
            setVisualHeartFlash(true);
            playClinicalBeep(520, 0.12, isMuted); 
            setTimeout(() => setVisualHeartFlash(false), 120);

            // Trigger compensatory pause! Push the next sinus beat back.
            lastSinusTriggerTime.current = now - (sinusRR * 0.4);
          }
        }
      }

      // Cleanup old triggers (keep array size small and clean)
      triggersRef.current = triggersRef.current.filter(tr => now - tr.time < 3.0);
    };

    // Rendering Sweep Cycle
    let lastTime = performance.now();
    
    const draw = () => {
      const nowTime = performance.now();
      const dt = (nowTime - lastTime) / 1000;
      lastTime = nowTime;

      const scaleWidth = canvas.scrollWidth || 600;
      const scaleHeight = canvas.scrollHeight || 300;
      
      // Determine pixels to draw in this frame
      const sweepIndex = sweepIndexRef.current;
      const pixelsPerSec = 175; // oscilloscope trace sweep speed
      const numPixels = Math.max(1, Math.floor(pixelsPerSec * dt));
      
      const pxTimeStep = 1 / pixelsPerSec; // time duration per horizontal pixel

      // Calculate and feed points into safety grid circular buffer
      for (let i = 0; i < numPixels; i++) {
        const stepTime = timeRef.current + i * pxTimeStep;
        
        // Update physics timers
        runSimulationStep(pxTimeStep);

        const v = calculateEKGVoltage(
          stepTime, 
          triggersRef.current, 
          isTorsadesActive, 
          isTorsadesActive ? timeRef.current * 0.22 : 0
        );
        
        const idx = (sweepIndex + i) % scaleWidth;
        bufferRef.current[idx] = v;
      }
      
      sweepIndexRef.current = (sweepIndex + numPixels) % scaleWidth;

      // Clear Screen
      ctx.fillStyle = '#070a13';
      ctx.fillRect(0, 0, scaleWidth, scaleHeight);

      // --- DRAW MILLER EKG GRID ---
      // Major lines (every 5mm / 25 pixels) and Minor lines (every 1mm / 5 pixels)
      ctx.lineWidth = 0.5;
      
      // Minor Grid Lines
      ctx.strokeStyle = '#1d1a18';
      ctx.beginPath();
      for (let x = 0; x < scaleWidth; x += 6) {
        ctx.moveTo(x, 0); ctx.lineTo(x, scaleHeight);
      }
      for (let y = 0; y < scaleHeight; y += 6) {
        ctx.moveTo(0, y); ctx.lineTo(scaleWidth, y);
      }
      ctx.stroke();

      // Major Grid Lines (stouter amber-red color)
      ctx.strokeStyle = '#392116';
      ctx.beginPath();
      for (let x = 0; x < scaleWidth; x += 30) {
        ctx.moveTo(x, 0); ctx.lineTo(x, scaleHeight);
      }
      for (let y = 0; y < scaleHeight; y += 30) {
        ctx.moveTo(0, y); ctx.lineTo(scaleWidth, y);
      }
      ctx.stroke();

      // Horizontal central ISO-baseline
      ctx.strokeStyle = '#272535';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, scaleHeight / 2);
      ctx.lineTo(scaleWidth, scaleHeight / 2);
      ctx.stroke();

      // --- PLOT GLOWING OSCILLOSCOPE BEAM ---
      // Center vertical point on canvas
      const centerY = scaleHeight / 2;
      // Convert mV to vertical pixels: 1mV = 60px displacement
      const mvToPx = 54; 

      ctx.shadowBlur = 0; // reset
      ctx.lineWidth = 2.5;

      // We plot connected lines. To create the sweeping medical monitor effect, 
      // we do NOT connect the points immediately ahead of the scan-head (creates blank gap)
      const currentHead = sweepIndexRef.current;
      const blankGap = 16; // width in pixels of blank sweep eraser-head
      
      ctx.beginPath();
      let firstPoint = true;

      for (let x = 0; x < scaleWidth; x++) {
        // Is this point currently inside the blanking gaps behind/ahead of sweep index?
        const isBlank = (x >= currentHead && x < currentHead + blankGap) ||
                        (currentHead + blankGap > scaleWidth && x < (currentHead + blankGap) % scaleWidth);
        if (isBlank) {
          firstPoint = true;
          continue;
        }

        const volt = bufferRef.current[x] || 0;
        const y = centerY - volt * mvToPx;

        if (firstPoint) {
          ctx.moveTo(x, y);
          firstPoint = false;
        } else {
          ctx.lineTo(x, y);
        }
      }

      // 1. CRT Secondary Glow Layer
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.lineWidth = 5;
      ctx.stroke();

      // 2. Vibrant Primary trace Line
      ctx.strokeStyle = isTorsadesActive ? '#ef4444' : '#10b981'; // Red for Torsades, emerald green for sinus
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // 3. Render bright Glowing Electron-Gun Scan Node at the sweep index head
      const headIdx = (currentHead - 1 + scaleWidth) % scaleWidth;
      const headVolt = bufferRef.current[headIdx] || 0;
      const headY = centerY - headVolt * mvToPx;

      ctx.fillStyle = isTorsadesActive ? '#fca5a5' : '#a7f3d0';
      ctx.beginPath();
      ctx.arc(headIdx, headY, 4.5, 0, 2 * Math.PI);
      ctx.fill();

      // Radial vector glow
      ctx.fillStyle = isTorsadesActive ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.4)';
      ctx.beginPath();
      ctx.arc(headIdx, headY, 11, 0, 2 * Math.PI);
      ctx.fill();

      animationId = requestAnimationFrame(draw);
    };

    animationId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [metrics, isMuted, isTorsadesActive, onTriggerTorsades, receptors]);

  // Determine medical alert messaging based on active conditions
  const alerts = useMemo(() => {
    if (!lastDiagnostics) return null;
    const items: string[] = [];

    if (isTorsadesActive) {
      items.push('Torsades de Pointes. R-on-T Extrasystole Event. Cardiac output compromised.');
    } else {
      if (lastDiagnostics.cardiacRhythm.includes('3rd-Degree')) {
        items.push('3rd-Degree AV Block. Complete dissociation of nodes. Escape rhythm initiated.');
      } else if (lastDiagnostics.cardiacRhythm.includes('Mobitz Type II')) {
        items.push('2nd-Degree AV Block (Mobitz II). 2:1 fixed nodal conduction delay.');
      } else if (lastDiagnostics.cardiacRhythm.includes('Mobitz Type I')) {
        items.push('2nd-Degree AV block (Wenckebach). Progressively lengthening PR interval.');
      } else if (lastDiagnostics.cardiacRhythm.includes('1st-Degree')) {
        items.push('1st-Degree AV block (PR interval prolonged > 200ms). Delayed nodal transit.');
      }

      if (lastDiagnostics.qtcInterval > 500) {
        items.push(`Severe QTc Prolongation (> 500ms): ${lastDiagnostics.qtcInterval}ms, high risk of Polymorphic VT.`);
      }

      if (receptors.nak_atpase < 0.38) {
        if (lastDiagnostics.cardiacRhythm.includes('Digoxin Toxicity')) {
          items.push('Monomorphic Ventricular Tachycardia triggered by extreme digitalis toxicity.');
        } else {
          items.push('Ventricular extrasystoles (PVC ectopic beats) triggered by Na+/K+-ATPase blockade.');
        }
      }
    }
    return items;
  }, [lastDiagnostics, isTorsadesActive, receptors]);

  return (
    <div id="ekg-monitor-frame" className="bg-[#0b0f19] border border-slate-800 rounded-xl p-4 shadow-2xl relative overflow-hidden flex flex-col h-full">
      {/* Top Banner Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div className={`p-1.5 rounded bg-slate-900 border text-emerald-400 ${isTorsadesActive ? 'text-red-500 animate-pulse border-red-900 bg-red-950/20' : 'border-slate-800'}`}>
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100 tracking-tight flex items-center gap-2">
              REAL-TIME LEAD II TELEMETRY
              {isTorsadesActive && (
                <span className="text-xs bg-red-500/10 text-red-400 px-2 py-0.5 rounded-full border border-red-500/20 font-mono tracking-widest animate-pulse">
                  CRITICAL ALERT
                </span>
              )}
            </h2>
            <p className="text-[10px] font-mono text-slate-400">SWEEP SPEED: 25 mm/s | AMP: 10 mm/mV</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Defibrillate Action (Only if Torsades or VT is triggered) */}
          {(isTorsadesActive || (lastDiagnostics?.cardiacRhythm || '').includes('Ventricular Tachycardia')) && (
            <button
              id="defib-btn"
              onClick={onDefibrillate}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-500 font-semibold text-white rounded text-xs tracking-wider font-sans uppercase flex items-center gap-1.5 shadow-lg shadow-red-900/30 border border-red-400/20 active:translate-y-px transition-all animate-bounce"
            >
              <Zap className="w-4 h-4 fill-white" />
              Defibrillate (Shock)
            </button>
          )}

          <button
            id="mute-toggle-btn"
            onClick={onToggleMute}
            className={`p-2 rounded border transition-colors flex items-center justify-center ${isMuted ? 'text-slate-500 bg-slate-950 border-slate-900' : 'text-slate-300 bg-slate-900 hover:bg-slate-800 border-slate-800'}`}
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main EKG Sweep Scope Screen */}
      <div className="relative group w-full flex-grow min-h-[180px] md:min-h-[224px]">
        <canvas
          ref={canvasRef}
          className="w-full h-full block rounded-lg cursor-crosshair border border-slate-950 shadow-inner bg-[#070a13]"
        />
        
        {/* CRT Scan Overlay lines */}
        <div className="absolute inset-0 pointer-events-none bg-radial-vignette opacity-[0.06] block" />
      </div>

      {/* Numerical Vital Sign Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4 bg-slate-950 p-3 rounded-lg border border-slate-900">
        
        {/* Heart Rate Panel */}
        <div className="border-r border-slate-900/80 pr-2 last:border-0">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold tracking-wide uppercase">
            <span>HR</span>
            <Heart className={`w-3.5 h-3.5 mr-1 ${isTorsadesActive ? 'text-red-500 animate-ping' : visualHeartFlash ? 'text-emerald-400 scale-125' : 'text-slate-600'} transition-transform duration-75`} />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`text-2xl font-mono font-bold tracking-tight ${isTorsadesActive ? 'text-red-500 animate-pulse' : lastDiagnostics && (lastDiagnostics.heartRate < 50 || lastDiagnostics.heartRate > 120) ? 'text-amber-500' : 'text-emerald-400'}`}>
              {isTorsadesActive ? '---' : lastDiagnostics?.heartRate || '72'}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">BPM</span>
          </div>
        </div>

        {/* PR Interval Panel */}
        <div className="border-r border-slate-900/80 pr-2 last:border-0">
          <div className="text-[10px] text-slate-400 font-semibold tracking-wide uppercase">PR Interval</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`text-2xl font-mono font-bold tracking-tight ${lastDiagnostics && lastDiagnostics.prInterval > 200 ? 'text-amber-400' : 'text-slate-100'}`}>
              {isTorsadesActive ? '---' : lastDiagnostics?.prInterval || '160'}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">ms</span>
          </div>
        </div>

        {/* QRS Duration Panel */}
        <div className="border-r border-slate-900/80 pr-2 last:border-0">
          <div className="text-[10px] text-slate-400 font-semibold tracking-wide uppercase">QRS Width</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`text-2xl font-mono font-bold tracking-tight ${lastDiagnostics && lastDiagnostics.qrsDuration > 115 ? 'text-cyan-400 font-semibold' : 'text-slate-100'}`}>
              {isTorsadesActive ? '---' : lastDiagnostics?.qrsDuration || '80'}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">ms</span>
          </div>
        </div>

        {/* QT Duration Panel             */}
        <div className="border-r border-slate-900/80 pr-2 last:border-0">
          <div className="text-[10px] text-slate-400 font-semibold tracking-wide uppercase">QT Interval</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-mono font-bold text-slate-100 tracking-tight">
              {isTorsadesActive ? '---' : lastDiagnostics?.qtInterval || '400'}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">ms</span>
          </div>
        </div>

        {/* Bazett's corrected QTc Panel */}
        <div className="last:border-0">
          <div className="text-[10px] text-slate-400 font-semibold tracking-wide uppercase">QTc (Bazett)</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`text-2xl font-mono font-bold tracking-tight ${lastDiagnostics && lastDiagnostics.qtcInterval > 490 ? 'text-purple-400 font-bold' : 'text-slate-100'}`}>
              {isTorsadesActive ? '---' : lastDiagnostics?.qtcInterval || '410'}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">ms</span>
          </div>
        </div>
      </div>

      {/* Primary Diagnostic Banner / Active Clinical Alarms */}
      <div className="mt-3 py-2 px-3 rounded bg-[#0e1628] border border-[#1b2b4d] flex items-center justify-between">
        <div>
          <div className="text-[9px] font-mono tracking-widest text-slate-400 uppercase">Current Rhythm</div>
          <div className={`text-xs font-semibold font-mono tracking-wider ${isTorsadesActive ? 'text-red-400 font-bold animate-pulse' : lastDiagnostics?.cardiacRhythm.includes('Normal') ? 'text-emerald-400' : 'text-amber-400'}`}>
            {isTorsadesActive ? 'POLYMORPHIC VT (TORSADES DE POINTES)' : lastDiagnostics?.cardiacRhythm || 'NORMAL SINUS RHYTHM'}
          </div>
        </div>
        <div className="text-[10px] font-mono text-slate-500">Lead II</div>
      </div>

      {/* Alarm Warning Logs */}
      {alerts && alerts.length > 0 && (
        <div id="ekg-alarms-container" className="mt-3 flex flex-col gap-1.5 p-2 bg-red-950/20 border border-red-900/30 rounded-lg">
          {alerts.map((alert, idx) => (
            <div key={idx} className="flex items-start gap-2.5 text-[11px] font-mono text-red-300">
              <ShieldAlert className="w-3.5 h-3.5 text-red-500 flex-shrink-0 mt-0.5 animate-pulse" />
              <span>{alert}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
