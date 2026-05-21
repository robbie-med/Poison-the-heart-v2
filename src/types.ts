/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum ControlMode {
  CLINICAL_DRUGS = 'CLINICAL_DRUGS',
  MANUAL_RECEPTORS = 'MANUAL_RECEPTORS',
}

export interface Receptors {
  beta1: number;       // 0.0 to 3.0 (normal = 1.0). Controls HR, PR, QT, and wave amplitude.
  muscarinic: number;  // 0.0 to 3.0 (normal = 1.0). Parasympathetic vagal tone. Decreases HR, prolongs PR.
  sodium: number;      // 0.1 to 1.5 (normal = 1.0). Controls QRS complex width (depolarization).
  potassium: number;   // 0.1 to 1.5 (normal = 1.0). hERG current. Controls QT interval (repolarization).
  calcium: number;     // 0.1 to 1.5 (normal = 1.0). L-type Ca2+ channel. Controls AV nodal delay and pacemaker HR.
  nak_atpase: number;  // 0.0 to 1.5 (normal = 1.0). Controls ST-segment sagging, QT shortening, and ventricular ectopic trigger state.
}

export interface Drug {
  id: string;
  name: string;
  class: string;
  mechanism: string;
  description: string;
  info: string;
  
  // PK parameters
  halfLife: number; // in simulation seconds (rapid decay to make it interactive!)
  maxConcentration: number; // for graphs
  bolusSize: number; // typical unit increments
  unit: string;
  
  // Dynamic PK state
  concentration: number; // current plasma level (0.0 to 10.0+)
  infusionRate: number;  // mcg/min or similar (increases steady state)
  
  // Primary targeted receptors and their affinity coefficients
  affinities: {
    beta1?: number;       // positive for agonist, negative for antagonist
    muscarinic?: number;  // positive for agonist/vagomimetic
    sodium?: number;      // negative for channel blocker
    potassium?: number;   // negative for channel blocker
    calcium?: number;     // negative for channel blocker
    nak_atpase?: number;  // negative for pump inhibitor
  };
  color: string; // for concentration plotting
}

export interface EKGMetrics {
  heartRate: number;      //bpm
  prInterval: number;     // ms
  qrsDuration: number;    // ms
  qtInterval: number;     // ms
  qtcInterval: number;    // ms
  rPeakAmp: number;       // mV
  stDeviation: number;    // mV
  cardiacRhythm: string;  // e.g. "Normal Sinus Rhythm", "Sinus Tachycardia", "Torsades de Pointes"
}

export interface SimulationState {
  controlMode: ControlMode;
  receptors: Receptors;
  drugs: Drug[];
  isMuted: boolean;
  ekgPoints: number[]; // circular buffer of plotted vertical pixels
  timeRunning: number; // elapsed simulation master seconds
  isTorsadesActive: boolean;
  torsadesPhase: number;
}
