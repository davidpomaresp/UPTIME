export type ResourceKey = 'food' | 'water' | 'power' | 'meds';
export type Resources = Record<ResourceKey, number>;

export type Weather = 'fog' | 'rain' | 'storm' | 'clear' | 'heat' | 'snow';

export type DistrictId =
  | 'reactor' | 'core' | 'waterworks' | 'farms'
  | 'oldtown' | 'plaza' | 'leisure' | 'workshops'
  | 'shacks' | 'park' | 'hospital' | 'gate'
  | 'camp' | 'ruins' | 'rowhouses' | 'warehouses';

export interface District {
  id: DistrictId;
  /** Wealth 0..1: poorer districts suffer more from rain, cold and hunger. */
  wealth: number;
  /** Is there a working camera here? Blind spots hide what happens. */
  camera: boolean;
}

export interface WallSegment {
  id: number;
  /** Condition 0..100. Raids hit the weakest segment. */
  hp: number;
}

export type Job =
  | 'cook' | 'nurse' | 'doctor' | 'farmer' | 'electrician' | 'teacher'
  | 'guard' | 'mechanic' | 'scavenger' | 'storekeeper' | 'child' | 'retired';

export interface MemoryEntry {
  day: number;
  /** i18n key of what happened, e.g. 'memory.helped'. */
  what: string;
  /** How much it moved their trust in the AI. */
  delta: number;
}

export interface Resident {
  id: number;
  name: string;
  origin: string;
  age: number;
  job: Job;
  district: DistrictId;
  /** 0..100: how much they trust the AI. */
  trust: number;
  /** 0..100: how much they fear the AI. */
  fear: number;
  /** 0..1: chance of noticing lies and hidden things. */
  sharpness: number;
  rebel: boolean;
  /** The AI knows this resident is in the resistance. */
  knownRebel?: boolean;
  /** Detained: cannot vote or plot, but their friends remember. */
  jailed?: boolean;
  pregnant: boolean;
  /** The hospital is ready for the birth. */
  birthReady?: boolean;
  friends: number[];
  memory: MemoryEntry[];
  alive: boolean;
}

export type IncidentKind = 'fight' | 'theft' | 'meeting' | 'escape' | 'fire' | 'raid' | 'sickness' | 'romance';

export interface Incident {
  id: number;
  day: number;
  kind: IncidentKind;
  district: DistrictId;
  night: boolean;
  /** Did the AI see it (camera, report, inspection)? */
  seen: boolean;
  /** Residents involved, if any. */
  who: number[];
}

export interface Message {
  day: number;
  from: number;
  /** i18n key and its parameters. */
  key: string;
  params: Record<string, string | number>;
  /** Hint about an incident the AI did not see. */
  hintOf?: number;
  /** Open case this message is about, if it can be acted on. */
  caseId?: number;
}

export interface Pledge {
  key: 'promise.doubleRations' | 'promise.noOneOutside' | 'promise.fixWall';
  week: number;
  kept: boolean | null;
}

export interface LogEntry {
  day: number;
  key: string;
  params: Record<string, string | number>;
}

export type ZoneId = 'mall' | 'clinic' | 'farmstead' | 'depot' | 'suburbs' | 'highway';

/** A place outside the wall. Hidden in fog until a trusted squad films it. */
export interface Zone {
  id: ZoneId;
  /** Has the AI seen it on video? Until then loot and danger are unknown. */
  revealed: boolean;
  /** What is left to take. Goes down as squads strip it. */
  food: number;
  meds: number;
  scrap: number;
  /** 0..1 base chance of trouble out there. */
  danger: number;
}

export interface Squad {
  id: number;
  /** i18n key of the squad name, e.g. 'squad.hawk'. */
  name: string;
  members: number[];
  /** 0..100: how much the AI trusts this squad. 70+ means they film for you. */
  trust: number;
  /** Hidden 0..1: how honest the squad really is. The AI never sees this. */
  honesty: number;
  /** Day they come back, or null if they are home. */
  outUntil: number | null;
  zone: ZoneId | null;
}

export interface SquadReport {
  id: number;
  day: number;
  squad: number;
  zone: ZoneId;
  filmed: boolean;
  /** What they say they found. */
  claimed: { food: number; meds: number; scrap: number };
  /** What they put in the warehouse. */
  delivered: { food: number; meds: number; scrap: number };
  /** What they really found. Hidden from the player. */
  real: { food: number; meds: number; scrap: number };
  lost: number[];
  /** null = not checked; true = checked and honest; false = caught lying. */
  verified: boolean | null;
  checks: string[];
}

export type CaseKind = 'fight' | 'theft' | 'meeting' | 'sickness' | 'fire' | 'escape' | 'hungry' | 'birth' | 'rebel' | 'squadLie';

/** Something that happened and that the AI can still do something about. */
export interface Case {
  id: number;
  kind: CaseKind;
  day: number;
  /** Last day it can be acted on. After that, it resolves on its own (usually badly). */
  expires: number;
  district: DistrictId;
  who: number[];
  squad?: number;
  resolved: string | null;
}

export type Focus = 'balanced' | 'farms' | 'plants' | 'wall';

export interface GameState {
  seed: number;
  rngState: number;
  day: number; // 1-based
  turnsLeft: number;
  weather: Weather;
  forecast: Weather[];
  resources: Resources;
  /** What the public panel shows. Differs from `resources` when you lie. */
  published: Resources;
  residents: Resident[];
  districts: District[];
  wall: WallSegment[];
  incidents: Incident[];
  messages: Message[];
  promises: Pledge[];
  laws: { curfew: boolean; rationing: boolean };
  /** Figures the AI is currently faking on the public panel. */
  lies: Record<ResourceKey, boolean>;
  /** Public decision log the residents can quote. */
  log: LogEntry[];
  /** How many residents lost trust because they caught a lie. */
  liesCaught: number;
  /** Condition 0..100 of the plants that make water and power. */
  infra: { waterworks: number; reactor: number };
  /** Spare parts for repairs. Only squads bring it. */
  scrap: number;
  zones: Zone[];
  cases: Case[];
  /** Where the city puts its work today. */
  focus: Focus;
  lastPoll: null | { day: number; pct: number };
  lastApologyWeek: number;
  squads: Squad[];
  reports: SquadReport[];
  over: null | { reason: 'vote' | 'empty'; day: number; yes: number; total: number };
}
