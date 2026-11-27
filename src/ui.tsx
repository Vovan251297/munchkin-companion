import React, { useEffect, useRef, useId, useCallback } from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  disabled = false,
  children,
  ...props
}: ButtonProps): React.JSX.Element {
  const variantClass = `btn-${variant}`;
  return (
    <button
      type={type}
      disabled={disabled}
      className={`btn ${variantClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export interface CardProps extends React.HTMLAttributes<HTMLElement> {}

export function Card({
  className = '',
  children,
  ...props
}: CardProps): React.JSX.Element {
  return (
    <section className={`card ${className}`.trim()} {...props}>
      {children}
    </section>
  );
}

export interface StepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
}

export function Stepper({
  label,
  value,
  onChange,
  disabled = false,
  min,
  max,
}: StepperProps): React.JSX.Element {
  const isMin = min !== undefined && value <= min;
  const isMax = max !== undefined && value >= max;

  const handleDecrement = () => {
    if (!disabled && !isMin) {
      onChange(value - 1);
    }
  };

  const handleIncrement = () => {
    if (!disabled && !isMax) {
      onChange(value + 1);
    }
  };

  return (
    <div className={`stepper ${disabled ? 'disabled' : ''}`}>
      <span className="stepper-label">{label}</span>
      <div className="stepper-controls">
        <button
          type="button"
          className="stepper-btn stepper-btn-dec"
          onClick={handleDecrement}
          disabled={disabled || isMin}
          aria-label={`Уменьшить: ${label}`}
        >
          −
        </button>
        <span
          className="stepper-value stat"
          role="status"
          aria-live="polite"
          aria-label={`${label}: ${value}`}
        >
          {value}
        </span>
        <button
          type="button"
          className="stepper-btn stepper-btn-inc"
          onClick={handleIncrement}
          disabled={disabled || isMax}
          aria-label={`Увеличить: ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

export interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: ToggleProps): React.JSX.Element {
  const id = useId();

  return (
    <label htmlFor={id} className={`toggle-label ${disabled ? 'disabled' : ''}`}>
      <span className="toggle-text">{label}</span>
      <span className="toggle-switch">
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="toggle-input"
        />
        <span className="toggle-slider" aria-hidden="true" />
      </span>
    </label>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function Select({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: SelectProps): React.JSX.Element {
  const id = useId();

  return (
    <div className={`select-group ${disabled ? 'disabled' : ''}`}>
      <label htmlFor={id} className="select-label">
        {label}
      </label>
      <div className="select-wrapper">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="select-control"
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <span className="select-arrow" aria-hidden="true">▼</span>
      </div>
    </div>
  );
}

export interface TabOption {
  value: string;
  label: string;
}

export interface TabsProps {
  label: string;
  value: string;
  options: TabOption[];
  onChange: (value: string) => void;
}

export function Tabs({
  label,
  value,
  options,
  onChange,
}: TabsProps): React.JSX.Element {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = options.length - 1;
    }

    if (nextIndex >= 0) {
      e.preventDefault();
      const nextOption = options[nextIndex];
      onChange(nextOption.value);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div role="tablist" aria-label={label} className="tabs">
      {options.map((option, idx) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            className={`tab-item ${isSelected ? 'active' : ''}`}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface ModalProps {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}

export function Modal({
  title,
  children,
  onClose,
}: ModalProps): React.JSX.Element {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const isClosingRef = useRef(false);
  const titleId = useId();

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    onClose();
  }, [onClose]);

  useEffect(() => {
    previousActiveElement.current = document.activeElement as HTMLElement | null;

    const findFocusables = (): HTMLElement[] => {
      if (!modalRef.current) return [];
      const selectors = [
        'button:not([disabled])',
        '[href]',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"]):not([disabled])',
      ].join(', ');
      const elements = Array.from(modalRef.current.querySelectorAll<HTMLElement>(selectors));
      return elements.filter(
        (node) => node.offsetParent !== null || node.offsetWidth > 0 || node.offsetHeight > 0
      );
    };

    const focusables = findFocusables();
    if (focusables.length > 0) {
      focusables[0].focus();
    } else {
      modalRef.current?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
        return;
      }

      if (e.key === 'Tab') {
        const elements = findFocusables();
        if (elements.length === 0) {
          e.preventDefault();
          return;
        }

        const first = elements[0];
        const last = elements[elements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !modalRef.current?.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !modalRef.current?.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousActiveElement.current && typeof previousActiveElement.current.focus === 'function') {
        previousActiveElement.current.focus();
      }
    };
  }, [handleClose]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="modal-panel"
      >
        <header className="modal-header">
          <h2 id={titleId} className="modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={handleClose}
            aria-label="Закрыть диалоговое окно"
          >
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export interface CharacterRowProps {
  name: string;
  detail?: string;
  power: number;
  onClick?: () => void;
}

export function CharacterRow({
  name,
  detail,
  power,
  onClick,
}: CharacterRowProps): React.JSX.Element {
  const content = (
    <>
      <div className="character-info">
        <span className="character-name">{name}</span>
        {detail && <span className="character-detail muted">{detail}</span>}
      </div>
      <div className="character-power stat" aria-label={`Сила: ${power}`}>
        {power}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className="character-row character-row-interactive"
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return <div className="character-row">{content}</div>;
}

export interface BattleSideProps {
  title: string;
  total: number;
  children: React.ReactNode;
}

export function BattleSide({
  title,
  total,
  children,
}: BattleSideProps): React.JSX.Element {
  return (
    <div className="battle-side">
      <header className="battle-side-header">
        <h3 className="battle-side-title">{title}</h3>
        <span className="battle-side-total stat" aria-label={`Суммарная сила: ${total}`}>
          {total}
        </span>
      </header>
      <div className="battle-side-content">{children}</div>
    </div>
  );
}
