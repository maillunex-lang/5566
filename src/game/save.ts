const KEY = "black-sands-save-v1";

export type SaveData = {
  v: 1;
  bestNight: number;
  bestGold: number;
  clears: number;
};

const EMPTY: SaveData = { v: 1, bestNight: 0, bestGold: 0, clears: 0 };

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.v !== 1) return { ...EMPTY };
    return {
      v: 1,
      bestNight: Number(parsed.bestNight) || 0,
      bestGold: Number(parsed.bestGold) || 0,
      clears: Number(parsed.clears) || 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode */
  }
}
