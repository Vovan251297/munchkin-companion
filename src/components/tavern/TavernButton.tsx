import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface TavernButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "parchment";
  icon?: ReactNode;
  fullWidth?: boolean;
  size?: "menu" | "action";
}

export function TavernButton({
  variant = "primary",
  icon,
  fullWidth = true,
  size = "menu",
  type = "button",
  className,
  children,
  ...rest
}: TavernButtonProps) {
  const classes = [
    "tavern-btn",
    `tavern-btn--${variant}`,
    size === "action" ? "tavern-btn--action" : "",
    fullWidth ? "tavern-btn--full" : "",
    icon ? "tavern-btn--with-icon" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {icon && (
        <span className="tavern-btn-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="tavern-btn-label">{children}</span>
    </button>
  );
}
