export type ClassId = "blade" | "bow" | "veil";

export type SkillDef = {
  name: string;
  key: string;
  cd: number;
  cost: number;
  blurb: string;
};

export type ClassDef = {
  id: ClassId;
  name: string;
  role: string;
  blurb: string;
  range: string;
  hp: number;
  mp: number;
  speed: number;
  skills: [SkillDef, SkillDef, SkillDef];
};

export const CLASSES: ClassDef[] = [
  {
    id: "blade",
    name: "Пепельный клинок",
    role: "Воин",
    blurb: "Рубит в упор. Вихрь, рывок и раскол земли.",
    range: "Ближний бой",
    hp: 150,
    mp: 72,
    speed: 6.15,
    skills: [
      { name: "Вихрь", key: "Q", cd: 6.5, cost: 16, blurb: "Круговой удар" },
      { name: "Рывок", key: "E", cd: 7, cost: 12, blurb: "Выпад сквозь строй" },
      { name: "Раскол", key: "R", cd: 11, cost: 26, blurb: "Удар по земле" },
    ],
  },
  {
    id: "bow",
    name: "Ночная тетива",
    role: "Следопыт",
    blurb: "Держит дистанцию. Залп, пронзание и ливень стрел.",
    range: "Дальний бой",
    hp: 112,
    mp: 84,
    speed: 6.55,
    skills: [
      { name: "Залп", key: "Q", cd: 5.5, cost: 14, blurb: "Три стрелы веером" },
      { name: "Пронзание", key: "E", cd: 7.5, cost: 18, blurb: "Сквозная стрела" },
      { name: "Ливень", key: "R", cd: 12, cost: 28, blurb: "Дождь по области" },
    ],
  },
  {
    id: "veil",
    name: "Вуаль огня",
    role: "Чародей",
    blurb: "Жжёт издалека. Снаряд, вспышка и метеор.",
    range: "Магия",
    hp: 96,
    mp: 120,
    speed: 6.05,
    skills: [
      { name: "Жар", key: "Q", cd: 4.5, cost: 12, blurb: "Самонаводящийся шар" },
      { name: "Вспышка", key: "E", cd: 8, cost: 22, blurb: "Огненное кольцо" },
      { name: "Метеор", key: "R", cd: 13, cost: 36, blurb: "Падает на цель" },
    ],
  },
];

export function classById(id: ClassId): ClassDef {
  return CLASSES.find((c) => c.id === id) ?? CLASSES[0];
}

export const ARENA = 24;

export type GameApi = {
  preview: (id: ClassId) => void;
  start: (id: ClassId) => void;
  pause: () => void;
  resume: () => void;
  retry: () => void;
  menu: () => void;
  nextNight: () => void;
  attackDown: () => void;
  attackUp: () => void;
  skill: (index: number) => void;
  dodge: () => void;
  potion: () => void;
  setJoy: (x: number, y: number) => void;
  toggleShake: () => void;
  toggleMute: () => void;
};
