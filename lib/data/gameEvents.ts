export type GameEvent = {
  id: string;
  categoryId: string;
  type: "release" | "update";
  date: string;
  label: string;
};

export const GAME_EVENTS: GameEvent[] = [
  {
    id: "endfield-release",
    categoryId: "Arknights_Endfield",
    type: "release",
    date: "2026-01-22",
    label: "명일방주: 엔드필드 출시",
  },
  {
    id: "genshin-6-3",
    categoryId: "Genshin_Impact",
    type: "update",
    date: "2026-12-10",
    label: "원신 6.3 업데이트",
  },
];
