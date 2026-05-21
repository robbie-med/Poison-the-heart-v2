/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Drug } from '../types';

export const INITIAL_DRUGS: Drug[] = [
  {
    id: 'epinephrine',
    name: 'Epinephrine',
    class: 'Adrenergic Agonist (Sympathomimetic)',
    mechanism: 'Direct alpha and beta receptor agonist',
    description: 'Increases heart rate and cardiac output. Stimulates pace-making sites and speeds ventricular conduction.',
    info: 'A major endogenous hormone. Clinically used for cardiac arrest, anaphylaxis, and severe bradycardia. On the EKG, this triggers pronounced Sinus Tachycardia, shortens the PR and QT intervals, and elevates wave amplitudes.',
    halfLife: 15, // fast clearance (15 simulation seconds) to allow rapid play!
    maxConcentration: 10,
    bolusSize: 2.0,
    unit: 'mcg',
    concentration: 0.0,
    infusionRate: 0.0,
    affinities: {
      beta1: 0.28,       // powerful beta-1 agonist
    },
    color: '#ef4444', // Red-500
  },
  {
    id: 'metoprolol',
    name: 'Metoprolol',
    class: 'Beta-Blocker (Class II Antiarrhythmic)',
    mechanism: 'Selective beta-1 adrenergic receptor antagonist',
    description: 'Decreases heart rate, slows AV node conduction, and reduces myocardial contractility.',
    info: 'Commonly prescribed for hypertension, chest pain, and heart rate control. Metoprolol blocks the stimulatory effect of Epinephrine. On the EKG, it causes Sinus Bradycardia, prolongs the PR interval, and can trigger 1st, 2nd, or 3rd-degree block.',
    halfLife: 28,
    maxConcentration: 10,
    bolusSize: 2.5,
    unit: 'mg',
    concentration: 0.0,
    infusionRate: 0.0,
    affinities: {
      beta1: -0.32,      // powerful beta-1 receptor antagonist
    },
    color: '#3b82f6', // Blue-500
  },
  {
    id: 'flecainide',
    name: 'Flecainide',
    class: 'Sodium Channel Blocker (Class IC)',
    mechanism: 'Potent Nav1.5 fast sodium channel inhibitor',
    description: 'Slows the upstroke (Phase 0) of the cardiac action potential, slowing conduction velocity in the ventricles.',
    info: 'Utilized to treat tachyarrhythmias (such as atrial fibrillation). Slows ventricular conduction, making the QRS complex noticeably wider. Avoided in patients with structural heart disease due to proarrhythmic risks.',
    halfLife: 40,
    maxConcentration: 10,
    bolusSize: 3.0,
    unit: 'mg',
    concentration: 0.0,
    infusionRate: 0.0,
    affinities: {
      sodium: -0.42,
    },
    color: '#06b6d4', // Cyan-500
  },
  {
    id: 'amiodarone',
    name: 'Amiodarone',
    class: 'Potassium Channel Blocker (Class III)',
    mechanism: 'hERG delay-rectifier potassium current blocker',
    description: 'Prolongs phase 3 repolarization and the overall action potential duration across all cardiac tissues.',
    info: 'A broad-spectrum antiarrhythmic containing iodine. Used for ventricular fibrillation and tachycardia. On the EKG, amiodarone markedly prolongs the QT interval. Prolongation of QTc above 500 ms increases the risk of Torsades de Pointes.',
    halfLife: 50,
    maxConcentration: 10,
    bolusSize: 3.0,
    unit: 'mg',
    concentration: 0.0,
    infusionRate: 0.0,
    affinities: {
      potassium: -0.45,
      beta1: -0.05,      // mild secondary beta block
      sodium: -0.05,     // mild secondary sodium block
    },
    color: '#a855f7', // Purple-500
  },
  {
    id: 'verapamil',
    name: 'Verapamil',
    class: 'Calcium Channel Blocker (Class IV)',
    mechanism: 'L-type voltage-gated calcium channel inhibitor',
    description: 'Slows depolarization rate of SA node and AV node pacemakers. Reduces heart rate and delays nodal conduction.',
    info: 'Principally coordinates rhythm control and reduces blood pressure. Excessive levels slow AV nodal conduction drastically, triggering various blocks. In toxic doses, it decoupling pacemaker triggers entirely, resulting in complete heart block.',
    halfLife: 32,
    maxConcentration: 10,
    bolusSize: 2.5,
    unit: 'mg',
    concentration: 0.0,
    infusionRate: 0.0,
    affinities: {
      calcium: -0.48,
    },
    color: '#eab308', // Yellow-500
  },
  {
    id: 'digoxin',
    name: 'Digoxin (Digitalis)',
    class: 'Cardiac Glycoside / Vagomimetic',
    mechanism: 'Inhibits cellular Na+/K+-ATPase; enhances vagal tone',
    description: 'Increases intracellular calcium (positive inotrope) and increases parasympathetic (vagal) outflow to the nodes.',
    info: 'Derived from the foxglove plant. Prescribed for atrial fibrillation and heart failure. On the EKG, it produces a characteristic sagging or scooped ST-segment depression. High levels induce delayed after-depolarizations, causing ectopic PVCs or Ventricular Tachycardia.',
    halfLife: 45,
    maxConcentration: 10,
    bolusSize: 1.5,
    unit: 'mcg',
    concentration: 0.0,
    infusionRate: 0.0,
    affinities: {
      nak_atpase: -0.55,
      muscarinic: 0.35,  // vagal stimulation effect
    },
    color: '#14b8a6', // Teal-500
  },
];

/**
 * Calculates current receptor values based on the simulation's active drug concentrations.
 * Integrates competitive antagonism and channel saturation mechanics.
 */
export function mapDrugsToReceptors(drugs: Drug[]): {
  beta1: number;
  muscarinic: number;
  sodium: number;
  potassium: number;
  calcium: number;
  nak_atpase: number;
} {
  const epi = drugs.find(d => d.id === 'epinephrine')?.concentration || 0;
  const met = drugs.find(d => d.id === 'metoprolol')?.concentration || 0;
  const fle = drugs.find(d => d.id === 'flecainide')?.concentration || 0;
  const ami = drugs.find(d => d.id === 'amiodarone')?.concentration || 0;
  const ver = drugs.find(d => d.id === 'verapamil')?.concentration || 0;
  const dig = drugs.find(d => d.id === 'digoxin')?.concentration || 0;

  // 1. Beta-1 Adrenergic Receptor
  // Epinephrine is an agonist. Metoprolol is a competitive antagonist.
  // Amiodarone is a weak antagonist.
  const b1AgonistDrive = epi * 0.35; // boost up to +2.5
  const b1AntagonistLoad = met * 1.5 + ami * 0.15; // competitive blockade denominator
  const beta1 = (1.0 + b1AgonistDrive) / (1.0 + b1AntagonistLoad);

  // 2. Muscarinic / Vagal Tone
  // Digoxin triggers vagal reflex, increasing muscarinic stimulation.
  const muscarinic = 1.0 + dig * 0.24;

  // 3. Sodium Channels (Nav1.5)
  // Flecainide is a potent blocker. Amiodarone is a weak sodium blocker.
  const sodiumBlock = (fle * 0.6 + ami * 0.12);
  const sodium = Math.max(0.2, 1.0 - (0.75 * sodiumBlock) / (1.8 + sodiumBlock));

  // 4. Potassium Channels (hERG / IKr)
  // Amiodarone is a potent blocker.
  const potassiumBlock = ami * 0.85;
  const potassium = Math.max(0.18, 1.0 - (0.8 * potassiumBlock) / (2.0 + potassiumBlock));

  // 5. Calcium Channels (L-type Ca2+)
  // Verapamil is a potent blocker.
  const calciumBlock = ver * 0.95;
  const calcium = Math.max(0.22, 1.0 - (0.78 * calciumBlock) / (1.5 + calciumBlock));

  // 6. Na+/K+-ATPase Pump
  // Digoxin is a direct pump blocker.
  const pumpBlock = dig * 1.6;
  const nak_atpase = Math.max(0.08, 1.0 - (0.92 * pumpBlock) / (2.0 + pumpBlock));

  return {
    beta1,
    muscarinic,
    sodium,
    potassium,
    calcium,
    nak_atpase,
  };
}
