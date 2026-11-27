import { useState } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { findChar, power, viewerCurseAck } from "../model/state";
import type { CurseAck, ModalState, Outcome } from "../model/types";
import { Button, CharacterRow, Modal } from "../ui";
import { charDetail } from "./shared";

function MonsterModal({ editId, onClose }: { editId: string | null; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const editing = editId ? state.battle?.monsters.find((m) => m.id === editId) : undefined;
  const [value, setValue] = useState(String(editing?.power ?? 10));

  const save = () => {
    const p = Number(value);
    if (!Number.isFinite(p) || p < 0) return;
    if (editId) dispatch(action.editMonster(editId, p));
    else dispatch(action.addMonster(p));
  };

  return (
    <Modal title={editing ? "Сила монстра" : "Добавить монстра"} onClose={onClose}>
      <div className="field">
        <label htmlFor="monster-power">Базовая сила монстра</label>
        <input
          id="monster-power"
          type="number"
          min={0}
          max={999}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
      </div>
      <p className="muted-note">Карты и их свойства остаются на игровом столе. Вводим только силу.</p>
      <div className="modal-actions">
        <Button variant="primary" onClick={save}>
          {editing ? "Сохранить" : "Добавить"}
        </Button>
        <Button onClick={onClose}>Отмена</Button>
      </div>
    </Modal>
  );
}

function HelperModal({ onClose }: { onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const heroId = state.battle?.heroId;
  const candidates = state.characters.filter((c) => c.id !== heroId);

  return (
    <Modal title="Добавить помощника" onClose={onClose}>
      <div className="stack">
        {candidates.length ? (
          candidates.map((c) => (
            <CharacterRow
              key={c.id}
              name={c.name}
              detail={charDetail(c)}
              power={power(c)}
              onClick={() => dispatch(action.addHelper(c.id))}
            />
          ))
        ) : (
          <p className="muted-note">Нет доступных участников.</p>
        )}
      </div>
    </Modal>
  );
}

function ResultModal({ onClose }: { onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const outcomes: Array<{ value: Outcome; label: string }> = [
    { value: "win", label: "Победа игроков" },
    { value: "loss", label: "Поражение игроков" },
    { value: "escape", label: "Побег" },
    { value: "other", label: "Другое завершение" },
  ];
  const outcomeLabel = outcomes.find((item) => item.value === outcome)?.label;
  const hero = state.battle ? findChar(state, state.battle.heroId) : undefined;
  const helper = state.battle?.helperId ? findChar(state, state.battle.helperId) : undefined;
  const cursedNext = [hero, helper].filter((c) => c?.curseNext).map((c) => c!.name);

  const finish = (clearCurseNext: boolean) => {
    if (!outcome) return;
    dispatch(action.finishBattle(outcome, clearCurseNext));
  };

  if (!outcome) {
    return (
      <Modal title="Завершить бой" onClose={onClose}>
        <p className="muted-note">Выберите исход вручную. Уровень после боя не изменится автоматически.</p>
        <div className="stack">
          {outcomes.map((o) => (
            <Button key={o.value} onClick={() => setOutcome(o.value)}>
              {o.label}
            </Button>
          ))}
        </div>
        <div className="modal-actions">
          <Button onClick={onClose}>Отмена</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Подтвердите завершение" onClose={onClose}>
      <p className="muted-note">
        Исход: <strong>{outcomeLabel}</strong>. Проверьте одноразовые проклятия участников.
      </p>
      {cursedNext.length > 0 ? (
        <>
          <p>
            Снять флаг «следующий бой» у участников: <strong>{cursedNext.join(", ")}</strong>?
            Флаг «каждый бой» сохранится до ручного изменения.
          </p>
          <div className="modal-actions">
            <Button variant="primary" onClick={() => finish(true)}>
              Снять и завершить
            </Button>
            <Button onClick={() => finish(false)}>Оставить флаг</Button>
            <Button variant="ghost" onClick={() => setOutcome(null)}>
              Назад
            </Button>
          </div>
        </>
      ) : (
        <>
          <p>У участников нет флага «следующий бой».</p>
          <div className="modal-actions">
            <Button variant="primary" onClick={() => finish(false)}>
              Подтвердить завершение
            </Button>
            <Button variant="ghost" onClick={() => setOutcome(null)}>
              Назад
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function ActionModal({ modal, onClose }: { modal: Extract<ModalState, { kind: "action" }>; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const c = findChar(state, modal.charId);
  const isReset = modal.action === "reset";
  const label = isReset ? "Сбросить персонажа?" : "Удалить из партии?";
  const body = isReset
    ? "Сбросит игровые характеристики персонажа до начальных значений, сохранив его профиль и историю."
    : "Уберёт персонажа из текущей партии. Постоянный профиль останется.";

  return (
    <Modal title={label} onClose={onClose}>
      <p className="muted-note">{c ? `${c.name}: ` : ""}{body}</p>
      <div className="modal-actions">
        <Button
          variant="danger"
          onClick={() => {
            dispatch(isReset ? action.resetCharacter(modal.charId) : action.deleteCharacter(modal.charId));
          }}
        >
          Подтвердить
        </Button>
        <Button onClick={onClose}>Отмена</Button>
      </div>
    </Modal>
  );
}

function GameEventModal({ charId, onClose }: { charId: string; onClose: () => void }) {
  const state = useGame();
  const dispatch = useDispatch();
  const c = findChar(state, charId);
  return (
    <Modal title="Учёт игровых событий" onClose={onClose}>
      <p className="muted-note">{c ? `${c.name} — ` : ""}отметьте действие с физическими картами для статистики.</p>
      <div className="stack">
        <Button onClick={() => dispatch(action.recordEvent("stolenGood", charId))}>Удачная кража</Button>
        <Button onClick={() => dispatch(action.recordEvent("stolenBad", charId))}>Неудачная кража</Button>
        <Button onClick={() => dispatch(action.recordEvent("cursesGot", charId))}>Получил проклятие</Button>
        <Button onClick={() => dispatch(action.recordEvent("cursesThrown", charId))}>Бросил проклятие</Button>
      </div>
      <div className="modal-actions">
        <Button onClick={onClose}>Отмена</Button>
      </div>
    </Modal>
  );
}

function ParticipantModal({ onClose }: { onClose: () => void }) {
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const submit = () => dispatch(action.addParticipant(name));
  return (
    <Modal title="Добавить игрока" onClose={onClose}>
      <div className="field">
        <label htmlFor="participant-name">Имя</label>
        <input
          id="participant-name"
          maxLength={30}
          placeholder="Имя персонажа"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
      </div>
      <div className="modal-actions">
        <Button variant="primary" onClick={submit}>
          Добавить
        </Button>
        <Button onClick={onClose}>Отмена</Button>
      </div>
    </Modal>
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

  return (
    <Modal title="Внимание! Проклятие" onClose={onAck}>
      <div className="curse-alert">
        <p>{text}</p>
        <p className="muted-note">
          Изучите карточку перед боем. Приложение не хранит текст карты и не применяет эффекты автоматически.
        </p>
      </div>
      <div className="modal-actions">
        <Button variant="primary" onClick={onAck}>
          Понятно, проверил карту
        </Button>
      </div>
    </Modal>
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
  if (modal.kind === "none" || modal.kind === "curse-alert") return null;

  switch (modal.kind) {
    case "monster":
      return <MonsterModal editId={modal.editId} onClose={close} />;
    case "helper":
      return <HelperModal onClose={close} />;
    case "result":
      return <ResultModal onClose={close} />;
    case "action":
      return <ActionModal modal={modal} onClose={close} />;
    case "game-event":
      return <GameEventModal charId={modal.charId} onClose={close} />;
    case "new-participant":
      return <ParticipantModal onClose={close} />;
    default:
      return null;
  }
}
