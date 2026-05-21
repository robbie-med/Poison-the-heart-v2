/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Receptors, EKGMetrics } from '../types';

export interface CardiacTrigger {
  id: string;
  type: 'sinus_p' | 'sinus_qrs' | 'ectopic_qrs';
  time: number; // simulation time in seconds when it triggered
  pr: number;
  qrsWidth: number;
  qt: number;
  stDeviation: number;
  tAmp: number;
  pAmp: number;
}

/**
 * Calculates the electrical potential (voltage in mV) at a specific simulation time t
 * based on active cardiac triggers in the history.
 */
export function calculateEKGVoltage(
  t: number,
  triggers: CardiacTrigger[],
  isTorsadesActive: boolean,
  torsadesPhase: number
): number {
  if (isTorsadesActive) {
    // Torsades de Pointes is polymorphic ventricular tachycardia.
    // Standard QRS complexes are replaced by a fast, sinusoidal-like wave 
    // whose amplitude twists/undulates over time.
    const carrierFreq = 4.8; // 4.8 Hz corresponds to ~288 bpm
    const modulationFreq = 0.08; // Twists every ~12.5 seconds
    
    // Create a beautiful, complex polymorphic waveform
    const baseWave = Math.sin(2 * Math.PI * carrierFreq * t) + 
                     0.25 * Math.sin(2 * Math.PI * (carrierFreq * 2) * t + 0.5) +
                     0.1 * Math.sin(2 * Math.PI * (carrierFreq * 3) * t + 1.2);
                     
    const envelope = Math.cos(2 * Math.PI * modulationFreq * t + torsadesPhase);
    
    // Add minor baseline drift and high frequency noise for realism
    const drift = 0.04 * Math.sin(2 * Math.PI * 0.15 * t);
    const noise = (Math.random() - 0.5) * 0.02;
    
    return (baseWave * envelope * 0.8) + drift + noise;
  }

  let voltage = 0.0;

  // We scan triggers from the last 2.2 seconds (waves dissipate after this)
  for (const trigger of triggers) {
    const s = t - trigger.time; // elapsed time since trigger
    if (s < 0 || s > 2.2) continue;

    if (trigger.type === 'sinus_p') {
      // P wave: atrial depolarization
      // Centered around 0.05 seconds, width ~0.02, shape: smooth positive dome
      const pCenter = 0.055;
      const pSigma = 0.016;
      voltage += trigger.pAmp * Math.exp(-Math.pow(s - pCenter, 2) / (2 * Math.pow(pSigma, 2)));
    } 
    
    else if (trigger.type === 'sinus_qrs') {
      // Ventricular depolarization (QRS) + ST segment + T wave (Repolarization)
      const w = trigger.qrsWidth; // width expansion multiplier (mainly from Na+ block)
      const sQRS = 0.0; // QRS starts immediately at trigger time (which is scheduled downstream of P wave)

      // 1. Q Wave (small negative deflection)
      const qCenter = sQRS + 0.012 * w;
      const qSigma = 0.005 * w;
      const qAmp = -0.16 / Math.sqrt(w);
      voltage += qAmp * Math.exp(-Math.pow(s - qCenter, 2) / (2 * Math.pow(qSigma, 2)));

      // 2. R Wave (tall positive spike)
      const rCenter = sQRS + 0.026 * w;
      const rSigma = 0.007 * w;
      const rAmp = 1.35 / Math.sqrt(w);
      voltage += rAmp * Math.exp(-Math.pow(s - rCenter, 2) / (2 * Math.pow(rSigma, 2)));

      // 3. S Wave (negative drop below baseline)
      const sCenter = sQRS + 0.042 * w;
      const sSigma = 0.009 * w;
      const sAmp = -0.38 / Math.sqrt(w);
      voltage += sAmp * Math.exp(-Math.pow(s - sCenter, 2) / (2 * Math.pow(sSigma, 2)));

      // 4. J-Point & ST Segment sagging or elevation
      // For Digoxin ST depression, it creates a classic "sagging" scooped curve
      if (trigger.stDeviation < 0) {
        // Digoxin-like sagging starts immediately after S-wave (~0.05s) and slowly recovers
        const stStart = sQRS + 0.045 * w;
        if (s > stStart) {
          const stOffset = s - stStart;
          // Curve that scoops down and rises back to baseline at the T wave
          const scoop = trigger.stDeviation * (stOffset / 0.16) * Math.exp(-3.2 * (stOffset / 0.32));
          voltage += scoop;
        }
      } else if (trigger.stDeviation > 0) {
        // General ST elevation (positive plateau)
        const stCenter = sQRS + 0.08 * w;
        const stSigma = 0.03 * w;
        voltage += trigger.stDeviation * Math.exp(-Math.pow(s - stCenter, 2) / (2 * Math.pow(stSigma, 2)));
      }

      // 5. T Wave (ventricular repolarization, broader dome)
      const tCenter = sQRS + trigger.qt - 0.06;
      // T-wave width matches QT interval ratio
      const tSigma = 0.038 * (trigger.qt / 0.38); 
      voltage += trigger.tAmp * Math.exp(-Math.pow(s - tCenter, 2) / (2 * Math.pow(tSigma, 2)));

      // 6. U Wave (small dome visible if Digoxin is active)
      const uCenter = tCenter + 0.15;
      if (Math.abs(trigger.stDeviation) > 0.1) {
        const uAmp = 0.04 * Math.abs(trigger.stDeviation);
        const uSigma = 0.05;
        voltage += uAmp * Math.exp(-Math.pow(s - uCenter, 2) / (2 * Math.pow(uSigma, 2)));
      }
    } 
    
    else if (trigger.type === 'ectopic_qrs') {
      // Premature Ventricular Contraction (PVC): wide, bizarre, deep QS complex, followed by tall discordant T wave
      const pvcWidth = 2.4; // extremely wide conduction path
      const sQRS = 0.0;

      // Deep wide QS complex (no separate Q, R, S)
      const qsCenter = sQRS + 0.06;
      const qsSigma = 0.032;
      const qsAmp = -1.2; // Massive negative hook
      voltage += qsAmp * Math.exp(-Math.pow(s - qsCenter, 2) / (2 * Math.pow(qsSigma, 2)));

      // Tall discordant positive T-wave (opposite direction of depolarization)
      const tCenter = sQRS + 0.34;
      const tSigma = 0.08;
      const tAmp = 0.55; 
      voltage += tAmp * Math.exp(-Math.pow(s - tCenter, 2) / (2 * Math.pow(tSigma, 2)));
    }
  }

  // Baseline drift and light natural noise for monitor authenticity
  const drift = 0.02 * Math.sin(Math.PI * 0.25 * t);
  const rawNoise = (Math.random() - 0.5) * 0.015;
  
  return voltage + drift + rawNoise;
}

/**
 * Calculates current real-time physiological metrics and clinical diagnosis
 * based on active receptor values.
 */
export function calculatePhysiology(receptors: Receptors): EKGMetrics {
  // 1. HEART RATE
  // Epinephrine increases HR (Beta-1 agonist). Metoprolol decreases HR (Beta-1 antagonist).
  // Muscarinic vagal stimulation (Digoxin, parasympathetic) slows HR.
  // L-type calcium blockade (Verapamil) slows pacemaker rate.
  const baseHR = 72;
  const b1Stim = receptors.beta1; // default 1.0
  const m2Stim = receptors.muscarinic; // default 1.0
  const caStim = receptors.calcium; // default 1.0

  // HR increases with relative Beta1 activation and decreases with muscarinic/calcium block
  let derivedHR = baseHR * (0.4 * b1Stim + 0.6) * (1.3 / (0.3 * m2Stim + 0.7)) * (0.8 * caStim + 0.2);
  
  // Bound HR logically
  derivedHR = Math.max(34, Math.min(185, derivedHR));

  // 2. PR INTERVAL
  // Normal PR is around 160ms.
  // Beta blockade (low b1), Calcium channel blockade (low Ca), Muscarinic stimulation (high vagal)
  // slow AV nodal conduction (longer PR). Beta adrenergic stimulation (high b1) speeds it (shorter PR).
  const basePR = 0.16; // 160ms
  let derivedPR = basePR * (1.5 / (0.5 * b1Stim + 0.5)) * (1.3 / (0.3 * caStim + 0.7)) * (0.12 * m2Stim + 0.88);
  
  // Bound PR
  derivedPR = Math.max(0.10, Math.min(0.38, derivedPR));

  // 3. QRS DURATION
  // Normal QRS is around 80ms (0.08s).
  // Sodium channel block (low receptors.sodium) slows ventricular conduction, widening QRS.
  const baseQRS = 0.08; // 80ms
  const naStim = receptors.sodium; // normal = 1.0. Lower means blocked.
  let derivedQRS = baseQRS * (1.0 / Math.pow(naStim, 0.65));
  
  // Bound QRS
  derivedQRS = Math.max(0.065, Math.min(0.19, derivedQRS));

  // 4. QT INTERVAL (unadjusted)
  // Potassium channel blockade (low receptors.potassium, i.e. hERG block) prolongs QT.
  // Epinephrine (high b1) shortens QT. Digoxin (low nak_atpase) shortens QT.
  const baseQT = 0.40; // 400ms at HR 60-70 bpm
  const kStim = receptors.potassium; // normal = 1.0. Lower means blocked.
  const atpaseStim = receptors.nak_atpase; // normal = 1.0. Lower means blocked.
  
  let derivedQT = baseQT * (1.0 / Math.pow(kStim, 0.55)) * (0.1 * b1Stim + 0.9) * (0.15 * atpaseStim + 0.85);

  // Bazett formula for QTc: QTc = QT / sqrt(RR).
  // EKG display normally shows rate-adapted QT interval. Since QT changes with heart rate,
  // let's adjust QT for heart rate (Bazett relation reverse-calculated)
  // RR interval in seconds:
  const rr = 60 / derivedHR;
  derivedQT = derivedQT * Math.sqrt(rr); // adjust QT to HR
  
  // Ensure physical limits of QT
  derivedQT = Math.max(0.24, Math.min(0.68, derivedQT));
  const derivedQTc = derivedQT / Math.sqrt(rr);

  // 5. R PEAK AMPLITUDE
  // Epinephrine increases amplitude, CCBs/Beta blockers decrease it slightly
  let rAmp = 1.35 * (0.15 * b1Stim + 0.85) * (0.05 * caStim + 0.95);
  rAmp = Math.max(0.6, Math.min(1.8, rAmp));

  // 6. ST SEGMENT DEVIATION
  // Digoxin (low nak_atpase) causes classic sagging (ST depression, negative deviation).
  const baseST = 0.0;
  let derivedST = baseST;
  if (atpaseStim < 0.9) {
    // Digoxin sagging: goes negative
    derivedST = -0.32 * (1.0 - atpaseStim);
  }
  
  // Heart Rhythm diagnostic label logic
  let label = 'Normal Sinus Rhythm';

  // Check blocks and arrhythmias
  const avConduction = (0.5 * receptors.calcium + 0.5) * (0.4 * receptors.beta1 + 0.6);
  
  if (kStim < 0.38 && b1Stim > 1.3) {
    // Condition for Torsades de Pointes (long QT + adrenergic trigger)
    label = 'Ventricular Fachycardia (Torsades de Pointes)';
  } else if (atpaseStim < 0.22) {
    // Extreme Digoxin toxicity triggers Ventricular Tachycardia
    label = 'Ventricular Tachycardia (Digoxin Toxicity)';
  } else if (derivedHR < 50) {
    label = 'Sinus Bradycardia';
  } else if (derivedHR > 100) {
    label = 'Sinus Tachycardia';
  }

  // If there's an AV conduction block (Beta blocker or CCB excess)
  if (label !== 'Ventricular Fachycardia (Torsades de Pointes)' && label !== 'Ventricular Tachycardia (Digoxin Toxicity)') {
    if (avConduction < 0.18) {
      label = '3rd-Degree AV Block (Complete Heart Block)';
    } else if (avConduction < 0.30) {
      label = '2nd-Degree AV Block (Mobitz Type II 2:1)';
    } else if (avConduction < 0.45) {
      label = '2nd-Degree AV Block (Mobitz Type I Wenckebach)';
    } else if (avConduction < 0.65) {
      label = '1st-Degree AV Block (PR Prolongation)';
    }
  }

  return {
    heartRate: Math.round(derivedHR),
    prInterval: Math.round(derivedPR * 1000),
    qrsDuration: Math.round(derivedQRS * 1000),
    qtInterval: Math.round(derivedQT * 1000),
    qtcInterval: Math.round(derivedQTc * 1000),
    rPeakAmp: rAmp,
    stDeviation: derivedST,
    cardiacRhythm: label,
  };
}
