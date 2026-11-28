import { useEffect, useState, type CSSProperties } from "react";

export type TavernDiceOverlayProps = {
  value: number | null;
  rollNonce: number;
  open?: boolean;
  onDismiss?: () => void;
};

/** Позиции точек на сетке 3×3 для граней 1..6. */
export const DICE_PIP_SLOTS: Record<number, readonly number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Углы поворота куба, чтобы грань N смотрела прямо на зрителя. */
const FACE_ROTATION: Record<number, { rx: string; ry: string }> = {
  1: { rx: "0deg", ry: "0deg" },
  2: { rx: "0deg", ry: "-90deg" },
  3: { rx: "-90deg", ry: "0deg" },
  4: { rx: "90deg", ry: "0deg" },
  5: { rx: "0deg", ry: "90deg" },
  6: { rx: "0deg", ry: "180deg" },
};

const ROLL_DURATION_MS = 1000;

export function DicePipGrid({
  face,
  className,
  pipClassName,
}: {
  face: number;
  className: string;
  pipClassName: string;
}) {
  const active = DICE_PIP_SLOTS[face] ?? DICE_PIP_SLOTS[1];
  return (
    <span className={className} aria-hidden="true">
      {Array.from({ length: 9 }, (_, idx) => (
        <span
          key={idx}
          className={active.includes(idx) ? `${pipClassName} ${pipClassName}--on` : pipClassName}
        />
      ))}
    </span>
  );
}

export function TavernDiceOverlay({
  value,
  rollNonce,
  open,
  onDismiss,
}: TavernDiceOverlayProps) {
  const [internalVisible, setInternalVisible] = useState(false);
  const [isRolling, setIsRolling] = useState(false);

  const validValue = value !== null && value >= 1 && value <= 6 ? value : null;
  const visible = (open !== undefined ? open : internalVisible) && rollNonce > 0 && validValue !== null;

  useEffect(() => {
    if (rollNonce <= 0 || validValue === null) {
      setInternalVisible(false);
      setIsRolling(false);
      return;
    }

    if (open === false) {
      setIsRolling(false);
      return;
    }

    setInternalVisible(true);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (reduced) {
      setIsRolling(false);
      return;
    }

    setIsRolling(true);
    const landTimer = window.setTimeout(() => {
      setIsRolling(false);
    }, ROLL_DURATION_MS);

    return () => {
      window.clearTimeout(landTimer);
    };
  }, [rollNonce, validValue, open]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInternalVisible(false);
        setIsRolling(false);
        onDismiss?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, onDismiss]);

  if (!visible || validValue === null) {
    return null;
  }

  const target = FACE_ROTATION[validValue];
  const cubeStyle = {
    "--dice-rx": target.rx,
    "--dice-ry": target.ry,
  } as CSSProperties;

  const handleDismiss = () => {
    setInternalVisible(false);
    setIsRolling(false);
    onDismiss?.();
  };

  return (
    <div
      className="tavern-dice-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={isRolling ? "Бросаем кубик d6" : `Кубик d6: выпало ${validValue}`}
      data-value={validValue}
      data-roll-nonce={rollNonce}
      data-rolling={isRolling ? "true" : "false"}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRolling) {
          handleDismiss();
        }
      }}
    >
      <div className="tavern-dice-stage" key={rollNonce}>
        {!isRolling && <div className="tavern-dice-glow" aria-hidden="true" />}

        <div className="tavern-dice-scene">
          <div
            className={
              isRolling
                ? "tavern-dice-cube tavern-dice-cube--rolling"
                : "tavern-dice-cube"
            }
            style={cubeStyle}
            aria-hidden="true"
          >
            {[1, 2, 3, 4, 5, 6].map((face) => (
              <div
                key={face}
                className={`tavern-dice-face tavern-dice-face--${face}${
                  !isRolling && face === validValue ? " tavern-dice-face--target" : ""
                }`}
                data-face={face}
              >
                <DicePipGrid
                  face={face}
                  className="tavern-dice-pips"
                  pipClassName="tavern-dice-pip"
                />
              </div>
            ))}
          </div>
        </div>

        <div
          className={
            isRolling
              ? "tavern-dice-shadow tavern-dice-shadow--rolling"
              : "tavern-dice-shadow"
          }
          aria-hidden="true"
        />

        {isRolling ? (
          <span className="tavern-dice-caption">Бросаем...</span>
        ) : (
          <div className="tavern-dice-result-actions">
            <span className="tavern-dice-caption">Выпало: {validValue}</span>
            <button
              type="button"
              className="tavern-dice-close-btn"
              onClick={handleDismiss}
            >
              Закрыть
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
