import type { DistrictId, Job, Zone } from './types';

/** First names and surnames by origin. Diversity is part of the design. */
export const ORIGINS: Record<string, { first: string[]; last: string[] }> = {
  es: { first: ['Lucía', 'Javier', 'Carmen', 'Hugo', 'Elena', 'Mateo', 'Rosa', 'Pablo'], last: ['Ferrer', 'Ruiz', 'Navarro', 'Ortega', 'Vidal', 'Serrano'] },
  ng: { first: ['Amara', 'Chidi', 'Ngozi', 'Tunde', 'Ifeoma', 'Emeka'], last: ['Okafor', 'Adeyemi', 'Eze', 'Balogun'] },
  jp: { first: ['Kenji', 'Aiko', 'Haruto', 'Yui', 'Sora', 'Mei'], last: ['Watanabe', 'Sato', 'Tanaka', 'Mori'] },
  ma: { first: ['Fatima', 'Youssef', 'Noor', 'Karim', 'Salma', 'Malik'], last: ['Haddad', 'El Amrani', 'Benali', 'Tazi'] },
  ru: { first: ['Dmitri', 'Olga', 'Ivan', 'Katya', 'Mikhail'], last: ['Volkov', 'Petrova', 'Sokolov', 'Ivanova'] },
  us: { first: ['Jake', 'Emma', 'Tyler', 'Grace', 'Marcus', 'Ava'], last: ['Miller', 'Johnson', 'Brooks', 'Carter'] },
  mx: { first: ['Diego', 'Valeria', 'Tomás', 'Ximena', 'Rafael'], last: ['Hernández', 'Morales', 'Castillo', 'Reyes'] },
  in: { first: ['Priya', 'Arjun', 'Ananya', 'Ravi', 'Kavya'], last: ['Sharma', 'Iyer', 'Patel', 'Nair'] },
};

export const DISTRICTS: { id: DistrictId; wealth: number; camera: boolean; homes: boolean }[] = [
  { id: 'reactor', wealth: 0.5, camera: true, homes: false },
  { id: 'core', wealth: 0.9, camera: true, homes: true },
  { id: 'waterworks', wealth: 0.5, camera: true, homes: false },
  { id: 'farms', wealth: 0.4, camera: true, homes: false },
  { id: 'oldtown', wealth: 0.6, camera: true, homes: true },
  { id: 'plaza', wealth: 0.5, camera: true, homes: false },
  { id: 'leisure', wealth: 0.6, camera: true, homes: true },
  { id: 'workshops', wealth: 0.4, camera: false, homes: true },
  { id: 'shacks', wealth: 0.1, camera: false, homes: true },
  { id: 'park', wealth: 0.5, camera: false, homes: false },
  { id: 'hospital', wealth: 0.6, camera: true, homes: false },
  { id: 'gate', wealth: 0.4, camera: true, homes: true },
  { id: 'camp', wealth: 0.1, camera: true, homes: true },
  { id: 'ruins', wealth: 0.2, camera: false, homes: true },
  { id: 'rowhouses', wealth: 0.55, camera: true, homes: true },
  { id: 'warehouses', wealth: 0.4, camera: true, homes: false },
];

export const ADULT_JOBS: Job[] = ['cook', 'nurse', 'doctor', 'farmer', 'farmer', 'electrician', 'teacher', 'guard', 'guard', 'mechanic', 'scavenger', 'storekeeper'];

/** Jobs that let a resident check a published figure against reality. */
export const CHECKS: Record<string, Job[]> = {
  food: ['cook', 'storekeeper', 'farmer'],
  water: ['electrician', 'mechanic'],
  power: ['electrician'],
  meds: ['nurse', 'doctor'],
};

/** Places outside the wall. Numbers are what is left at the start. */
export const ZONES: Omit<Zone, 'revealed'>[] = [
  { id: 'suburbs', food: 140, meds: 10, scrap: 40, danger: 0.08 },
  { id: 'farmstead', food: 260, meds: 0, scrap: 15, danger: 0.12 },
  { id: 'mall', food: 200, meds: 20, scrap: 60, danger: 0.2 },
  { id: 'clinic', food: 20, meds: 90, scrap: 25, danger: 0.22 },
  { id: 'highway', food: 60, meds: 15, scrap: 120, danger: 0.28 },
  { id: 'depot', food: 120, meds: 40, scrap: 150, danger: 0.4 },
];

export const SQUAD_NAMES = ['squad.hawk', 'squad.raven', 'squad.wolf'];
