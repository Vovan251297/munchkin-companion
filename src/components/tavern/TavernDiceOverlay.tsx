import { useEffect, useState, type CSSProperties } from "react";

export type TavernDiceOverlayProps = {
  value: number | null;
  rollNonce: number;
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

const ROLL_DURATION_MS = 850;
const HOLD_AFTER_LAND_MS = 1100;
const FADE_DURATION_MS = 220;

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

export function TavernDiceOverlay({ value, rollNonce, onDismiss }: TavernDiceOverlayProps) {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  const validValue = value !== null && value >= 1 && value <= 6 ? value : null;

  useEffect(() => {
    if (rollNonce <= 0 || validValue === null) {
      setVisible(false);
      setFading(false);
      return;
    }

    setVisible(true);
    setFading(false);

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, ROLL_DURATION_MS + HOLD_AFTER_LAND_MS);

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
      setFading(false);
      onDismiss?.();
    }, ROLL_DURATION_MS + HOLD_AFTER_LAND_MS + FADE_DURATION_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [rollNonce, validValue, onDismiss]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setVisible(false);
        setFading(false);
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
    setVisible(false);
    setFading(false);
    onDismiss?.();
  };

  return (
    <div
      className={fading ? "tavern-dice-overlay tavern-dice-overlay--fading" : "tavern-dice-overlay"}
      role="status"
      aria-live="polite"
      aria-label={`Кубик d6: выпало ${validValue}`}
      data-value={validValue}
      data-roll-nonce={rollNonce}
      onClick={handleDismiss}
    >
      <div className="tavern-dice-stage" key={rollNonce}>
        <div className="tavern-dice-glow" aria-hidden="true" />
        <div className="tavern-dice-cube" style={cubeStyle} aria-hidden="true">
          {[1, 2, 3, 4, 5, 6].map((face) => (
            <div
              key={face}
              className={`tavern-dice-face tavern-dice-face--${face}${
                face === validValue ? " tavern-dice-face--target" : ""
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
        <span className="tavern-dice-caption">Выпало: {validValue}</span>
      </div>
    </div>
  );
}
