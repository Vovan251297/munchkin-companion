import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

export interface TavernSettingRowProps {
  label: string;
  htmlFor?: string;
  control: ReactNode;
  description?: string;
  className?: string;
}

export function TavernSettingRow({
  label,
  htmlFor,
  control,
  description,
  className,
}: TavernSettingRowProps) {
  const rowClass = ["tavern-setting-row", className].filter(Boolean).join(" ");

  return (
    <div className={rowClass}>
      <div className="tavern-setting-meta">
        {htmlFor ? (
          <label className="tavern-setting-label" htmlFor={htmlFor}>
            {label}
          </label>
        ) : (
          <span className="tavern-setting-label">{label}</span>
        )}
        {description && <span className="tavern-setting-desc">{description}</span>}
      </div>
      <div className="tavern-setting-control">{control}</div>
    </div>
  );
}

export interface TavernInputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string;
}

export const TavernInput = forwardRef<HTMLInputElement, TavernInputProps>(
  function TavernInput({ error, className, id, ...rest }, ref) {
    const fallbackId = useId();
    const inputId = id ?? fallbackId;
    const errorId = error ? `${inputId}-error` : undefined;
    const inputClass = ["tavern-input", error ? "tavern-input--error" : "", className]
      .filter(Boolean)
      .join(" ");

    return (
      <div className="tavern-field">
        <input
          ref={ref}
          id={inputId}
          className={inputClass}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          {...rest}
        />
        {error && (
          <p id={errorId} className="tavern-field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

export type TavernSelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function TavernSelect({ className, children, ...rest }: TavernSelectProps) {
  const selectClass = ["tavern-select", className].filter(Boolean).join(" ");

  return (
    <select className={selectClass} {...rest}>
      {children}
    </select>
  );
}

export interface TavernSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

export function TavernSwitch({
  checked,
  onChange,
  label,
  id,
  disabled = false,
  className,
}: TavernSwitchProps) {
  const classes = [
    "tavern-switch",
    checked ? "tavern-switch--checked" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={classes}
      onClick={() => onChange(!checked)}
    >
      <span className="tavern-switch-track" aria-hidden="true">
        <span className="tavern-switch-thumb" />
      </span>
    </button>
  );
}

export interface TavernStepperProps {
  value: number;
  displayValue?: string;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

export function TavernStepper({
  value,
  displayValue,
  min,
  max,
  step = 1,
  onChange,
  label,
  disabled = false,
  className,
}: TavernStepperProps) {
  const stepperClass = ["tavern-stepper", className].filter(Boolean).join(" ");
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  const handleDecrease = () => {
    if (!canDecrease) return;
    onChange(Math.max(min, value - step));
  };

  const handleIncrease = () => {
    if (!canIncrease) return;
    onChange(Math.min(max, value + step));
  };

  return (
    <div className={stepperClass} role="group" aria-label={label}>
      <button
        type="button"
        className="tavern-stepper-btn"
        aria-label={`Уменьшить: ${label}`}
        disabled={!canDecrease}
        onClick={handleDecrease}
      >
        −
      </button>
      <span className="tavern-stepper-value">{displayValue ?? String(value)}</span>
      <button
        type="button"
        className="tavern-stepper-btn"
        aria-label={`Увеличить: ${label}`}
        disabled={!canIncrease}
        onClick={handleIncrease}
      >
        +
      </button>
    </div>
  );
}
