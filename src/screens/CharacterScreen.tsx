import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { activeChar, canCurse, canEditIdentity } from "../model/state";
import { CLASSES, GENDERS, RACES, SECOND_CLASSES } from "../model/constants";
import { Button, Select, Tabs, Toggle } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";
import { KpiGrid, StatTiles, charDetail } from "./shared";

export function CharacterScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const c = activeChar(state);

  const editAllowed = canEditIdentity(state, c.id);
  const curseAllowed = canCurse(state, c.id);

  const backScreen = state.role === "admin" ? "admin" : "player";

  const raceLabel = c.halfBlood ? "Раса 1" : "Раса";
  const classLabel = c.superMunchkin ? "Класс 1" : "Класс";

  const raceOptions = RACES.map((r) => ({ value: r, label: r, disabled: r === c.race2 }));
  const race2Options = [
    { value: "", label: "Не выбран" },
    ...RACES.map((r) => ({ value: r, label: r, disabled: r === c.race })),
  ];
  const classOptions = CLASSES.map((cl) => ({ value: cl, label: cl, disabled: cl === c.cls2 }));
  const class2Options = [
    { value: "", label: "Не выбран" },
    ...SECOND_CLASSES.map((cl) => ({ value: cl, label: cl, disabled: cl === c.cls })),
  ];

  return (
    <ScreenShell>
      <TopBar
        title="Карточка персонажа"
        onBack={() => dispatch(action.go(backScreen))}
        right={<Button variant="ghost" onClick={() => dispatch(action.go("stats"))} aria-label="Статистика">▤</Button>}
      />

      <div className="panel-hero">
        <strong>{c.name}</strong>
      </div>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 20 }}>{c.name}</strong>
          <div className="muted">{charDetail(c)}</div>
        </div>
        <span className="muted">{c.dead ? "Мёртв" : "Участник"}</span>
      </div>

      <Tabs
        label="Раздел"
        value={state.profileTab}
        options={[
          { value: "main", label: "Основное" },
          { value: "stats", label: "Статистика" },
        ]}
        onChange={(v) => dispatch(action.setProfileTab(v as "main" | "stats"))}
      />

      {state.profileTab === "stats" ? (
        <div className="stack" style={{ marginTop: 12 }}>
          <StatTiles c={c} />
          <Button onClick={() => dispatch(action.go("stats"))}>Вся статистика</Button>
        </div>
      ) : (
        <div className="stack" style={{ marginTop: 12 }}>
          <KpiGrid level={c.level} bonus={c.bonus} />

          {state.battle && !editAllowed ? (
            <div className="pill-warning">Во время активного боя изменение расы, класса и пола заблокировано.</div>
          ) : null}

          <div className="stack character-fields">
            <Select
              label="Пол"
              value={c.gender}
              options={GENDERS.map((g) => ({ value: g, label: g }))}
              onChange={(v) => dispatch(action.setGender(c.id, v as typeof GENDERS[number]))}
              disabled={!editAllowed}
            />

            <Toggle
              label="Полукровка"
              checked={c.halfBlood}
              onChange={() => dispatch(action.toggleHalfBlood(c.id))}
              disabled={!editAllowed}
            />
            <Select
              label={raceLabel}
              value={c.race}
              options={raceOptions}
              onChange={(v) => dispatch(action.setRace(c.id, v))}
              disabled={!editAllowed}
            />
            {c.halfBlood ? (
              <Select
                label="Раса 2"
                value={c.race2 ?? ""}
                options={race2Options}
                onChange={(v) => dispatch(action.setRace2(c.id, v))}
                disabled={!editAllowed}
              />
            ) : null}

            <Toggle
              label="Суперманчкин"
              checked={c.superMunchkin}
              onChange={() => dispatch(action.toggleSuperMunchkin(c.id))}
              disabled={!editAllowed}
            />
            <Select
              label={classLabel}
              value={c.cls}
              options={classOptions}
              onChange={(v) => dispatch(action.setClass(c.id, v))}
              disabled={!editAllowed}
            />
            {c.superMunchkin ? (
              <Select
                label="Класс 2"
                value={c.cls2 ?? ""}
                options={class2Options}
                onChange={(v) => dispatch(action.setClass2(c.id, v))}
                disabled={!editAllowed}
              />
            ) : null}

            <div className="divider" />
            <Toggle
              label="Проклятие на следующий бой"
              checked={c.curseNext}
              onChange={() => dispatch(action.toggleCurse(c.id, "curseNext"))}
              disabled={!curseAllowed}
            />
            <Toggle
              label="Проклятие на каждый бой"
              checked={c.curseAlways}
              onChange={() => dispatch(action.toggleCurse(c.id, "curseAlways"))}
              disabled={!curseAllowed}
            />
          </div>
        </div>
      )}
    </ScreenShell>
  );
}
