import type { ClassId, GameApi } from "@/game/content";

export type Screen = "title" | "play" | "pause" | "dead" | "win";

export type HudState = {
  screen: Screen;
  ready: boolean;
  classId: ClassId;
  hp: number;
  hpMax: number;
  mp: number;
  mpMax: number;
  stamina: number;
  staminaMax: number;
  level: number;
  xp: number;
  xpNext: number;
  gold: number;
  kills: number;
  night: number;
  time: number;
  potions: number;
  potionCd: number;
  skills: { cd: number; max: number }[];
  toast: string;
  combo: number;
  objective: string;
  bestNight: number;
  shakeOn: boolean;
  muted: boolean;
  bossUp: boolean;
};

export const INITIAL_HUD: HudState = {
  screen: "title",
  ready: false,
  classId: "blade",
  hp: 150,
  hpMax: 150,
  mp: 72,
  mpMax: 72,
  stamina: 100,
  staminaMax: 100,
  level: 1,
  xp: 0,
  xpNext: 46,
  gold: 0,
  kills: 0,
  night: 1,
  time: 0,
  potions: 2,
  potionCd: 0,
  skills: [
    { cd: 0, max: 6.5 },
    { cd: 0, max: 7 },
    { cd: 0, max: 11 },
  ],
  toast: "",
  combo: 0,
  objective: "Зачистите руины",
  bestNight: 0,
  shakeOn: true,
  muted: false,
  bossUp: false,
};

let state: HudState = INITIAL_HUD;
const listeners = new Set<() => void>();

export function getHud(): HudState {
  return state;
}

export function getServerHud(): HudState {
  return INITIAL_HUD;
}

export function subscribeHud(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function patchHud(partial: Partial<HudState>) {
  state = { ...state, ...partial };
  for (const listener of listeners) listener();
}

let api: GameApi | null = null;

export function setGameApi(next: GameApi | null) {
  api = next;
}

export function gameApi(): GameApi | null {
  return api;
}
