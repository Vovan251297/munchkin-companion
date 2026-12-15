import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { findChar, power, viewerCurseAck } from "../model/state";
import type { CurseAck, ModalState, PartyRoomSummary } from "../model/types";
import { charDetail } from "./shared";
import {
  CloseIcon,
  CrownIcon,
  CurseIcon,
  HelperIcon,
  HeroIcon,
  LevelIcon,
  MonsterIcon,
  ParchmentCard,
  PowerIcon,
  ScrollIcon,
  SwordsIcon,
  TavernButton,
  TavernInput,
  TavernStepper,
  WarningIcon,
} from "../components/tavern";

interface TavernModalProps {
  title: string;
  icon?: ReactNode;
  blocking?: boolean;
  accent?: "default" | "danger";
  onClose: () => void;
  children: ReactNode;
}

function TavernModal({
  title,
  icon,
  blocking = false,
  accent = "default",
  onClose,
  children,
}: TavernModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (blocking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [blocking, onClose]);

  return (
    <div
      className="tavern-modal-backdrop"
      onClick={(e) => {
        if (!blocking && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="tavern-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <ParchmentCard className="tavern-modal-card">
          <div className={`tavern-modal-head${accent === "danger" ? " tavern-modal-head--danger" : ""}`}>
            <div className="tavern-modal-title-wrap">
              {icon && <span className="tavern-modal-title-icon" aria-hidden="true">{icon}</span>}
              <h2 id={titleId} className="tavern-modal-title">
                {title}
              </h2>
            </div>
            {!blocking && (
              <button
                type="button"
                className="tavern-modal-close"
                aria-label="Закрыть"
                onClick={onClose}
              >
                <CloseIcon size={18} />
              </button>
            )}
          </div>
          <div className="tavern-card-rule" aria-hidden="true" />
          <div className="tavern-modal-body">{children}</div>
        </ParchmentCard>
      </div>
    </div>
  );
}

function MonsterModal({ editId, onClose }: { editId: string | null; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const editing = editId ? state.battle?.monsters.find((m) => m.id === editId) : undefined;
  const [powerValue, setPowerValue] = useState<number>(editing?.power ?? 10);

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    const clamped = Math.max(0, Math.min(999, Math.round(powerValue)));
    if (editId) dispatch(action.editMonster(editId, clamped));
    else dispatch(action.addMonster(clamped));
  };

  return (
    <TavernModal
      title={editing ? "Изменить монстра" : "Добавить монстра"}
      icon={<MonsterIcon size={18} />}
      onClose={onClose}
    >
      <form className="tavern-modal-form" onSubmit={save}>
        <div className="tavern-modal-field-row">
          <span className="tavern-setting-label">Сила монстра</span>
          <TavernStepper
            label="Сила монстра"
            value={powerValue}
            min={0}
            max={999}
            step={1}
            onChange={setPowerValue}
          />
        </div>
        <TavernInput
          id="monster-power"
          type="number"
          min={0}
          max={999}
          aria-label="Точная сила монстра"
          value={String(powerValue)}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isFinite(next)) setPowerValue(Math.max(0, Math.min(999, next)));
          }}
        />
        <p className="tavern-table-note">
          Карты и их свойства остаются на игровом столе. Вводим только силу.
        </p>
        <div className="tavern-modal-actions">
          <TavernButton variant="primary" size="action" type="submit">
            {editing ? "Сохранить" : "Добавить"}
          </TavernButton>
          <button type="button" className="tavern-modal-cancel" onClick={onClose}>
            Отмена
          </button>
        </div>
      </form>
    </TavernModal>
  );
}

function HelperModal({ onClose }: { onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const heroId = state.battle?.heroId;
  const candidates = state.characters.filter((c) => c.id !== heroId);

  return (
    <TavernModal
      title="Выбрать помощника"
      icon={<HelperIcon size={18} />}
      onClose={onClose}
    >
      <div className="tavern-modal-list">
        {candidates.length > 0 ? (
          candidates.map((c) => (
            <button
              key={c.id}
              type="button"
              className="tavern-modal-candidate"
              onClick={() => dispatch(action.addHelper(c.id))}
            >
              <div className="tavern-modal-candidate-info">
                <div className="tavern-battle-entry-head">
                  <HeroIcon size={16} />
                  <span className="tavern-battle-entry-name">{c.name}</span>
                  {c.cursed && (
                    <span className="tavern-table-badge-curse">
                      <CurseIcon size={13} />
                      <span>Проклят</span>
                    </span>
                  )}
                </div>
                <span className="tavern-battle-entry-sub">{charDetail(c)}</span>
              </div>
              <span className="tavern-battle-entry-power">
                <PowerIcon size={14} />
                <strong>{power(c)}</strong>
              </span>
            </button>
          ))
        ) : (
          <p className="tavern-table-note">Нет доступных помощников</p>
        )}
      </div>
      <button type="button" className="tavern-modal-cancel" onClick={onClose}>
        Отмена
      </button>
    </TavernModal>
  );
}

function ResultModal({ onClose }: { onClose: () => void }) {
  const dispatch = useDispatch();

  return (
    <TavernModal title="Завершить бой" icon={<SwordsIcon size={18} />} onClose={onClose}>
      <p className="tavern-table-note">
        Выберите исход вручную. Уровни и бонусы не изменятся автоматически.
      </p>
      <div className="tavern-modal-outcomes">
        <TavernButton
          variant="primary"
          size="action"
          onClick={() => dispatch(action.finishBattle("win"))}
        >
          Победа игрока
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.finishBattle("escape"))}
        >
          Смывка
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.finishBattle("loss"))}
        >
          Победа монстра
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.finishBattle("monsters-discarded"))}
        >
          Монстры скинуты
        </TavernButton>
      </div>
      <button type="button" className="tavern-modal-cancel" onClick={onClose}>
        Отмена
      </button>
    </TavernModal>
  );
}

function ActionModal({
  modal,
  onClose,
}: {
  modal: Extract<ModalState, { kind: "action" }>;
  onClose: () => void;
}) {
  const state = useGame();
  const dispatch = useDispatch();
  const c = findChar(state, modal.charId);
  const isReset = modal.action === "reset";
  const label = isReset ? "Сбросить персонажа?" : "Удалить из партии?";
  const body = isReset
    ? "Сбросит игровые характеристики персонажа до начальных значений, сохранив его профиль и историю."
    : "Уберёт персонажа из текущей партии. Постоянный профиль останется.";

  return (
    <TavernModal title={label} onClose={onClose}>
      <p className="tavern-table-note">
        {c ? `${c.name}: ` : ""}
        {body}
      </p>
      <div className="tavern-modal-actions">
        <TavernButton
          variant="primary"
          size="action"
          onClick={() => {
            dispatch(
              isReset
                ? action.resetCharacter(modal.charId)
                : action.deleteCharacter(modal.charId),
            );
          }}
        >
          Подтвердить
        </TavernButton>
        <button type="button" className="tavern-modal-cancel" onClick={onClose}>
          Отмена
        </button>
      </div>
    </TavernModal>
  );
}

function GameEventModal({ charId, onClose }: { charId: string; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const c = findChar(state, charId);

  return (
    <TavernModal title="Учёт игровых событий" onClose={onClose}>
      <p className="tavern-table-note">
        {c ? `${c.name} — ` : ""}отметьте действие с физическими картами для статистики.
      </p>
      <div className="tavern-modal-outcomes">
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.recordEvent("stolenGood", charId))}
        >
          Удачная кража
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.recordEvent("stolenBad", charId))}
        >
          Неудачная кража
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.recordEvent("cursesGot", charId))}
        >
          Получил проклятие
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          onClick={() => dispatch(action.recordEvent("cursesThrown", charId))}
        >
          Бросил проклятие
        </TavernButton>
      </div>
      <button type="button" className="tavern-modal-cancel" onClick={onClose}>
        Отмена
      </button>
    </TavernModal>
  );
}

function TheftModal({ charId, onClose }: { charId: string; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const c = findChar(state, charId);
  const record = (success: boolean) => {
    dispatch(action.recordTheft(charId, success));
    // У клиента экшен уходит интентом хосту; модалку закрываем локально.
    dispatch(action.closeModal());
  };

  return (
    <TavernModal title="Воровство" icon={<SwordsIcon size={18} />} onClose={onClose}>
      <p className="tavern-table-note tavern-theft-lead">
        {c ? (
          <>
            <strong>{c.name}</strong>: выберите исход попытки кражи.
          </>
        ) : (
          "Выберите исход попытки кражи."
        )}
      </p>
      <div className="tavern-modal-outcomes">
        <TavernButton variant="primary" size="action" onClick={() => record(true)}>
          Удачно
        </TavernButton>
        <TavernButton
          variant="parchment"
          size="action"
          className="tavern-btn--danger-subtle"
          onClick={() => record(false)}
        >
          Провал
        </TavernButton>
      </div>
      <button type="button" className="tavern-modal-cancel" onClick={onClose}>
        Отмена
      </button>
    </TavernModal>
  );
}

function ParticipantModal({ onClose }: { onClose: () => void }) {
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Введите имя участника");
      return;
    }
    dispatch(action.addParticipant(trimmed));
  };

  return (
    <TavernModal title="Добавить участника" onClose={onClose}>
      <form className="tavern-modal-form" noValidate onSubmit={submit}>
        <label htmlFor="participant-name" className="tavern-setting-label">
          Имя участника
        </label>
        <TavernInput
          id="participant-name"
          maxLength={30}
          placeholder="Введите имя"
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(undefined);
          }}
        />
        <div className="tavern-modal-actions">
          <TavernButton variant="primary" size="action" type="submit">
            Добавить
          </TavernButton>
          <button type="button" className="tavern-modal-cancel" onClick={onClose}>
            Отмена
          </button>
        </div>
      </form>
    </TavernModal>
  );
}

function CurseAlertDialog({ text, onAck }: { text: string; onAck: () => void }) {
  return (
    <TavernModal
      title="Проклятие в бою!"
      icon={
        <span className="tavern-modal-curse-icons">
          <CurseIcon size={20} />
          <WarningIcon size={20} />
        </span>
      }
      blocking
      accent="danger"
      onClose={onAck}
    >
      <div className="tavern-modal-curse-box">
        <p className="tavern-modal-curse-lead">{text}</p>
        <p className="tavern-modal-curse-note">
          Изучите карточку перед боем. Эффект проклятия нужно учесть по картам на столе — флаг
          после боя автоматически не снимается.
        </p>
      </div>
      <TavernButton variant="primary" size="action" onClick={onAck}>
        Понял, учту в бою
      </TavernButton>
    </TavernModal>
  );
}

function CurseAlertModal({ ack, onAck }: { ack: CurseAck; onAck: () => void }) {
  const state = useGame();
  const c = findChar(state, ack.charId);
  const participant = ack.participant === "hero" ? "герой" : "помощник";
  const text =
    ack.audience === "admin"
      ? `В бою участвует ${participant} ${c?.name ?? "персонаж"} с отметкой проклятия.`
      : `Ваш персонаж ${c?.name ?? "персонаж"} участвует в бою как ${participant} с отметкой проклятия.`;
  return <CurseAlertDialog text={text} onAck={onAck} />;
}

function FirstMonsterModal({ charId, onClose }: { charId: string; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const hero = findChar(state, charId);
  const [powerValue, setPowerValue] = useState(1);
  const [error, setError] = useState<string | undefined>(undefined);

  const setPower = (value: number) => {
    setPowerValue(Math.max(1, Math.min(999, Math.round(value))));
    if (error) setError(undefined);
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const power = Math.round(powerValue);
    if (!Number.isFinite(power) || power < 1) {
      setError("Введите силу монстра от 1");
      return;
    }
    dispatch(action.startBattle(charId, power));
  };

  return (
    <TavernModal title="Первый монстр" icon={<MonsterIcon size={18} />} onClose={onClose}>
      <form className="tavern-modal-form tavern-first-monster-form" onSubmit={submit}>
        <p className="tavern-table-note">
          {hero ? `${hero.name} вступает в бой. ` : ""}Укажите силу первого монстра.
        </p>
        <div className="tavern-modal-field-row">
          <span className="tavern-setting-label">Сила монстра</span>
          <TavernStepper
            label="Сила первого монстра"
            value={powerValue}
            min={1}
            max={999}
            step={1}
            onChange={setPower}
          />
        </div>
        <TavernInput
          id="first-monster-power"
          type="number"
          min={1}
          max={999}
          aria-label="Точная сила первого монстра"
          value={String(powerValue)}
          error={error}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (Number.isFinite(parsed) && e.target.value !== "") setPower(parsed);
          }}
        />
        <div className="tavern-modal-actions">
          <TavernButton variant="primary" size="action" type="submit">
            Начать бой
          </TavernButton>
          <button type="button" className="tavern-modal-cancel" onClick={onClose}>
            Отмена
          </button>
        </div>
      </form>
    </TavernModal>
  );
}

function FinishPartyModal({
  suggestedWinnerIds,
  triggeredByWinLevel,
  onClose,
}: {
  suggestedWinnerIds: string[];
  triggeredByWinLevel: boolean;
  onClose: () => void;
}) {
  const state = useGame();
  const dispatch = useDispatch();
  const [selected, setSelected] = useState<string[]>(suggestedWinnerIds);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    setSelected(suggestedWinnerIds);
  }, [suggestedWinnerIds.join("|")]);

  const toggle = (id: string) => {
    setError(undefined);
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const confirm = () => {
    if (selected.length === 0) {
      setError("Выберите хотя бы одного победителя");
      return;
    }
    dispatch(action.finishParty(selected));
  };

  return (
    <TavernModal
      title={triggeredByWinLevel ? "Победный уровень достигнут" : "Завершить партию"}
      icon={<CrownIcon size={18} />}
      onClose={onClose}
    >
      <p className={triggeredByWinLevel ? "tavern-finish-party-banner" : "tavern-table-note"}>
        {triggeredByWinLevel
          ? "Кто победил в этой партии? Можно выбрать одного или нескольких победителей."
          : "Выберите победителя или нескольких победителей, затем завершите партию."}
      </p>
      <div className="tavern-modal-list tavern-finish-party-list" role="group" aria-label="Победители партии">
        {state.characters.map((c) => {
          const checked = selected.includes(c.id);
          return (
            <label
              key={c.id}
              className={`tavern-modal-candidate tavern-winner-option${checked ? " tavern-winner-option--selected" : ""}`}
            >
              <input
                type="checkbox"
                className="tavern-winner-checkbox"
                checked={checked}
                onChange={() => toggle(c.id)}
                aria-label={`Победитель: ${c.name}`}
              />
              <div className="tavern-modal-candidate-info">
                <div className="tavern-battle-entry-head">
                  <HeroIcon size={16} />
                  <span className="tavern-battle-entry-name">{c.name}</span>
                </div>
                <span className="tavern-battle-entry-sub">{charDetail(c)}</span>
              </div>
              <span
                className="tavern-power-pill tavern-power-pill--xs tavern-power-pill--level"
                aria-label={`Уровень ${c.level}`}
              >
                <LevelIcon size={13} />
                <strong>{c.level}</strong>
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p className="tavern-field-error" role="alert">
          {error}
        </p>
      )}
      <div className="tavern-modal-actions">
        <TavernButton variant="primary" size="action" onClick={confirm}>
          {triggeredByWinLevel ? "Зафиксировать победу" : "Завершить партию"}
        </TavernButton>
        <button type="button" className="tavern-modal-cancel" onClick={onClose}>
          {triggeredByWinLevel ? "Продолжить партию" : "Отмена"}
        </button>
      </div>
    </TavernModal>
  );
}

function PartyFinishedModal({
  winnerNames,
  roomSummary,
  onClose,
}: {
  winnerNames: string[];
  roomSummary: PartyRoomSummary;
  onClose: () => void;
}) {
  const dispatch = useDispatch();
  return (
    <TavernModal title="Партия завершена" icon={<CrownIcon size={18} />} onClose={onClose}>
      <div className="tavern-victory-box">
        <span className="tavern-victory-crown" aria-hidden="true">
          <CrownIcon size={24} />
        </span>
        <span className="tavern-victory-label">
          {winnerNames.length > 1 ? "Победители" : "Победитель"}
        </span>
        <strong className="tavern-victory-names">
          {winnerNames.length > 0 ? winnerNames.join(", ") : "—"}
        </strong>
      </div>
      <div className="tavern-victory-summary">
        <div className="tavern-victory-stat">
          <span>Комната</span>
          <strong>{roomSummary.roomCode || "—"}</strong>
        </div>
        <div className="tavern-victory-stat">
          <span>Участников</span>
          <strong>{roomSummary.participants}</strong>
        </div>
        <div className="tavern-victory-stat">
          <span>Боёв</span>
          <strong>{roomSummary.battles}</strong>
        </div>
      </div>
      <div className="tavern-modal-actions">
        <TavernButton
          variant="primary"
          size="action"
          icon={<ScrollIcon size={18} />}
          onClick={() => {
            dispatch(action.closeModal());
            dispatch(action.go("stats"));
            dispatch(action.setStatsTab("all"));
          }}
        >
          История партий
        </TavernButton>
        <button type="button" className="tavern-modal-cancel" onClick={onClose}>
          На главную
        </button>
      </div>
    </TavernModal>
  );
}

export function ModalHost() {
  const state = useGame();
  const dispatch = useDispatch();
  const modal = state.modal;
  const close = () => dispatch(action.closeModal());
  const curseAck = viewerCurseAck(state);

  // Блокирующее подтверждение важнее прочих модалок и не теряется при
  // переключении роли/профиля или перезагрузке.
  if (curseAck) {
    return <CurseAlertModal ack={curseAck} onAck={() => dispatch(action.ackCurse(curseAck.id))} />;
  }
  if (modal.kind === "curse-alert") {
    // Предупреждение перед стартом боя: подтверждение открывает ввод первого монстра.
    const charId = modal.charId;
    if (!charId) return null;
    return (
      <CurseAlertDialog
        text={modal.text}
        onAck={() =>
          dispatch(action.openModal({ kind: "first-monster", charId, curseConfirmed: true }))
        }
      />
    );
  }
  if (modal.kind === "none") return null;

  switch (modal.kind) {
    case "monster":
      return <MonsterModal editId={modal.editId} onClose={close} />;
    case "first-monster":
      return <FirstMonsterModal charId={modal.charId} onClose={close} />;
    case "helper":
      return <HelperModal onClose={close} />;
    case "result":
      return <ResultModal onClose={close} />;
    case "action":
      return <ActionModal modal={modal} onClose={close} />;
    case "game-event":
      return <GameEventModal charId={modal.charId} onClose={close} />;
    case "theft":
      return <TheftModal charId={modal.charId} onClose={close} />;
    case "new-participant":
      return <ParticipantModal onClose={close} />;
    case "finish-party":
      return (
        <FinishPartyModal
          suggestedWinnerIds={modal.suggestedWinnerIds}
          triggeredByWinLevel={modal.triggeredByWinLevel}
          onClose={close}
        />
      );
    case "party-finished":
      return (
        <PartyFinishedModal
          winnerNames={modal.winnerNames}
          roomSummary={modal.roomSummary}
          onClose={close}
        />
      );
    default:
      return null;
  }
}
