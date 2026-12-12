import type { Rng } from './rng';
import type { Weather } from './types';

/**
 * Seasons advance week by week. The opening is fixed so the tutorial
 * always starts the same way: fog, heavy rain, clearing, first snow.
 */
const OPENING: Weather[] = ['fog', 'rain', 'clear', 'snow'];
const SEASONS: Weather[][] = [
  ['snow', 'snow', 'fog', 'storm'], // winter
  ['rain', 'clear', 'rain', 'fog'], // spring
  ['clear', 'heat', 'heat', 'storm'], // summer
  ['fog', 'rain', 'storm', 'clear'], // autumn
];

export function weatherForWeek(week: number, rng: Rng): Weather {
  if (week <= OPENING.length) return OPENING[week - 1] as Weather;
  const season = SEASONS[Math.floor((week - OPENING.length - 1) / 6) % SEASONS.length] as Weather[];
  return rng.pick(season);
}

/** Forecast for the next three weeks, less reliable the further away. */
export function forecast(week: number, rng: Rng): Weather[] {
  const reliability = [0.9, 0.7, 0.5];
  const all: Weather[] = ['fog', 'rain', 'storm', 'clear', 'heat', 'snow'];
  return reliability.map((p, i) => (rng.chance(p) ? weatherForWeek(week + i + 1, rng) : rng.pick(all)));
}

export interface WeatherEffect {
  farmYield: number; // multiplier on daily food production
  waterDrain: number; // extra water used per day
  powerDrain: number; // extra power used per day
  wallDecay: number; // hp lost per wall segment per day
  outsideRisk: number; // added risk for squads outside (used later)
  nightIncidents: number; // multiplier on night incidents
  cameraLoss: number; // chance a camera fails for the day
}

export const EFFECTS: Record<Weather, WeatherEffect> = {
  fog: { farmYield: 0.9, waterDrain: 0, powerDrain: 0, wallDecay: 0.2, outsideRisk: 0.3, nightIncidents: 1.3, cameraLoss: 0.25 },
  rain: { farmYield: 1.15, waterDrain: -2, powerDrain: 0, wallDecay: 0.6, outsideRisk: 0.2, nightIncidents: 0.9, cameraLoss: 0.05 },
  storm: { farmYield: 0.7, waterDrain: -2, powerDrain: 2, wallDecay: 1.5, outsideRisk: 0.5, nightIncidents: 1.1, cameraLoss: 0.2 },
  clear: { farmYield: 1.0, waterDrain: 1, powerDrain: 0, wallDecay: 0.1, outsideRisk: 0, nightIncidents: 1.0, cameraLoss: 0 },
  heat: { farmYield: 0.85, waterDrain: 3, powerDrain: 1, wallDecay: 0.1, outsideRisk: 0.1, nightIncidents: 1.4, cameraLoss: 0 },
  snow: { farmYield: 0, waterDrain: 0, powerDrain: 4, wallDecay: 0.8, outsideRisk: 0.6, nightIncidents: 0.8, cameraLoss: 0.1 },
};
