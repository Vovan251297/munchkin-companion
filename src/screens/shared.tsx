// Общие куски разметки для экранов.
import type { SessionCharacter } from "../model/types";
import type { ProfileHistorySummary } from "../model/history";
import { StatTile } from "../components/bits";

export function charDetail(c: SessionCharacter): string {
  const races = [c.race, ...(c.halfBlood && c.race2 ? [c.race2 as string] : [])].join(" / ");
  const classes = [c.cls, ...(c.superMunchkin && c.cls2 ? [c.cls2 as string] : [])].join(" / ");
  return `${races} · ${classes} · ${c.gender}`;
}

export function KpiGrid({ level, bonus }: { level: number; bonus: number }) {
  return (
    <div className="grid">
      <StatTile label="Уровень" value={level} />
      <StatTile label="Бонус" value={(bonus > 0 ? "+" : "") + bonus} />
      <StatTile label="Сила" value={level + bonus} />
    </div>
  );
}

/** Сводные показатели профиля за всё время (архив + текущее участие). */
export function ProfileStatTiles({ summary }: { summary: ProfileHistorySummary }) {
  const items: Array<[string, number | string]> = [
    ["Всего боёв", summary.fights],
    ["Побед в боях", summary.wins],
    ["Поражений", summary.losses],
    ["Побегов", summary.escapes],
    ["Иных исходов", summary.otherOutcomes],
    ["Ассистов", summary.assists],
    ["Макс. сила", summary.maxPower],
    ["Макс. перевес", summary.bestMargin ?? "—"],
    ["Удачных краж", summary.stolenGood],
    ["Неудачных краж", summary.stolenBad],
    ["Получено проклятий", summary.cursesGot],
    ["Брошено проклятий", summary.cursesThrown],
  ];
  return (
    <div className="grid">
      {items.map(([label, value]) => (
        <StatTile key={label} label={label} value={value} />
      ))}
    </div>
  );
}

export function StatTiles({ c }: { c: SessionCharacter }) {
  const items: Array<[string, number]> = [
    ["Всего боёв", c.fights],
    ["Побед в боях", c.wins],
    ["Поражений", c.losses],
    ["Побегов", c.escapes],
    ["Ассистов", c.assists],
    ["Макс. сила", c.maxPower],
    ["Макс. перевес", c.bestMargin],
    ["Удачных краж", c.stolenGood],
    ["Неудачных краж", c.stolenBad],
    ["Получено проклятий", c.cursesGot],
    ["Брошено проклятий", c.cursesThrown],
  ];
  return (
    <div className="grid">
      {items.map(([label, value]) => (
        <StatTile key={label} label={label} value={value} />
      ))}
    </div>
  );
}
