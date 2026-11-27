import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  currentChar,
  describeDelta,
  findChar,
  formatTimer,
  heroTotal,
  monsterTotal,
  personalBattlePower,
  power,
} from "../model/state";
import { BattleSide, Button, Stepper } from "../ui";
import { ScreenShell, TopBar, TimerPanel } from "../components/Shell";
import { charDetail } from "./shared";

export function BattleScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const admin = state.role === "admin";

  if (!state.battle) {
    return (
      <ScreenShell>
        <TopBar title="Текущий бой" onBack={() => dispatch(action.go(admin ? "admin" : "player"))} />
        <p className="muted-note">Сейчас нет активного боя.</p>
        <Button onClick={() => dispatch(action.go("admin"))}>Вернуться</Button>
      </ScreenShell>
    );
  }

  const b = state.battle;
  const hero = findChar(state, b.heroId);
  const helper = b.helperId ? findChar(state, b.helperId) : undefined;
  const h = heroTotal(state, b);
  const m = monsterTotal(b);
  const delta = describeDelta(h, m);

  const mods = (side: "hero" | "monster") => (
    <>
      <Stepper
        label="Бонус"
        value={side === "hero" ? b.heroBonus : b.monsterBonus}
        min={0}
        onChange={(v) => dispatch(action.battleMod(side === "hero" ? "heroBonus" : "monsterBonus", v - (side === "hero" ? b.heroBonus : b.monsterBonus)))}
      />
      <Stepper
        label="Штраф"
        value={side === "hero" ? b.heroDebuff : b.monsterDebuff}
        min={0}
        onChange={(v) => dispatch(action.battleMod(side === "hero" ? "heroDebuff" : "monsterDebuff", v - (side === "hero" ? b.heroDebuff : b.monsterDebuff)))}
      />
    </>
  );

  const heroChildren = (
    <>
      <div className="roster">
        {hero ? (
          <div className="roster-entry">
            <span style={{ flex: 1, minWidth: 0 }}>{hero.name}</span>
            <strong>{power(hero)}</strong>
          </div>
        ) : null}
        {helper ? (
          <div className="roster-entry">
            <span style={{ flex: 1, minWidth: 0 }}>{helper.name} · помощник</span>
            <strong>{power(helper)}</strong>
            {admin ? (
              <button type="button" className="roster-remove" aria-label="Убрать помощника" onClick={() => dispatch(action.removeHelper())}>
                ×
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {admin ? (
        <>
          {mods("hero")}
          <Button variant="secondary" disabled={!!b.helperId} onClick={() => dispatch(action.openModal({ kind: "helper" }))}>
            + Добавить помощника
          </Button>
        </>
      ) : null}
    </>
  );

  const monsterChildren = (
    <>
      <div className="roster">
        {b.monsters.map((monster) => (
          <div className="roster-entry" key={monster.id}>
            <span style={{ flex: 1, minWidth: 0 }}>{monster.name}</span>
            <strong>{monster.power}</strong>
            {admin ? (
              <>
                <button
                  type="button"
                  className="roster-remove"
                  aria-label="Изменить силу монстра"
                  onClick={() => dispatch(action.openModal({ kind: "monster", editId: monster.id }))}
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="roster-remove"
                  aria-label="Удалить монстра"
                  onClick={() => dispatch(action.removeMonster(monster.id))}
                >
                  ×
                </button>
              </>
            ) : null}
          </div>
        ))}
      </div>
      {admin ? (
        <>
          {mods("monster")}
          <Button variant="secondary" onClick={() => dispatch(action.openModal({ kind: "monster", editId: null }))}>
            + Добавить монстра
          </Button>
        </>
      ) : null}
    </>
  );

  const me = currentChar(state);
  const myInBattle = me.id === b.heroId || me.id === b.helperId;

  return (
    <ScreenShell>
      <TopBar
        title="Текущий бой"
        onBack={() => dispatch(action.go(admin ? "admin" : "player"))}
        right={<Button variant="ghost" onClick={() => dispatch(action.go("journal"))} aria-label="Журнал">☰</Button>}
      />

      {state.settings.fightTimer ? (
        <TimerPanel
          label="Бой"
          left={formatTimer(state.timerLeft)}
          running={state.timerRunning}
          onToggle={() => dispatch(action.toggleTimer())}
          onExtend={() => dispatch(action.extendTimer())}
          onStop={() => dispatch(action.stopTimer())}
          onReset={() => dispatch(action.resetTimer("fight"))}
          readOnly={!admin}
        />
      ) : null}

      <div className="battle-grid">
        <BattleSide title="Игроки" total={h}>
          {heroChildren}
        </BattleSide>
        <BattleSide title="Монстры" total={m}>
          {monsterChildren}
        </BattleSide>
      </div>

      <div className="delta-box">
        <div className="muted">Разница в силе</div>
        <div className="delta-value" data-testid="delta-value">
          {delta.value}
        </div>
        <span className="muted">{delta.side}</span>
      </div>

      <div style={{ marginTop: 12 }}>
        <h2 className="section-title">Мой персонаж</h2>
        <div className="hero-card" data-testid="own-battle-card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <strong>{me.name}</strong>
            <strong>{personalBattlePower(me, b)} сила</strong>
          </div>
          <div className="muted">{charDetail(me)}</div>
          {!myInBattle && !b.helperId ? (
            <>
              <div className="divider" />
              <div className="muted">
                При вашей помощи: {h + power(me)} против {m}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {admin ? (
        <div className="actions">
          <Button variant="primary" onClick={() => dispatch(action.openModal({ kind: "result" }))}>
            Завершить бой
          </Button>
        </div>
      ) : null}
    </ScreenShell>
  );
}
