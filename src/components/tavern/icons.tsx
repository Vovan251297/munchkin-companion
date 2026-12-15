import { useId, type SVGProps } from "react";

export interface TavernIconProps {
  size?: number;
  className?: string;
  title?: string;
}

function iconA11yProps(title?: string): SVGProps<SVGSVGElement> {
  if (title) {
    return {
      role: "img",
      "aria-label": title,
    };
  }
  return {
    "aria-hidden": true,
    focusable: false,
  };
}

export function PlayIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M7.2 4.6C6.3 4.1 5.2 4.7 5.2 5.7v12.6c0 1 1.1 1.6 2 1.1l11.5-6.3c.9-.5.9-1.7 0-2.2L7.2 4.6z" />
    </svg>
  );
}

export function WifiIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M12 5.2c-3.9 0-7.5 1.5-10.2 4a1.1 1.1 0 1 0 1.5 1.6 12.8 12.8 0 0 1 17.4 0 1.1 1.1 0 1 0 1.5-1.6c-2.7-2.5-6.3-4-10.2-4zm0 4.1c-2.8 0-5.4 1.1-7.4 2.9a1.1 1.1 0 1 0 1.5 1.6 8.8 8.8 0 0 1 11.8 0 1.1 1.1 0 1 0 1.5-1.6c-2-1.8-4.6-2.9-7.4-2.9zm0 4.1c-1.7 0-3.3.7-4.5 1.8a1.1 1.1 0 1 0 1.5 1.6 4.7 4.7 0 0 1 6 0 1.1 1.1 0 1 0 1.5-1.6c-1.2-1.1-2.8-1.8-4.5-1.8zm0 3.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z" />
    </svg>
  );
}

export function ScrollIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7.5 3.5h11A2.5 2.5 0 0 1 21 6v1.2a1.5 1.5 0 0 1-1.5 1.5H18V18a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 18v-1.2a1.5 1.5 0 0 1 1.5-1.5H6V6a2.5 2.5 0 0 1 1.5-2.5zm1 4.8a.85.85 0 0 0 0 1.7h7a.85.85 0 0 0 0-1.7h-7zm0 3.4a.85.85 0 0 0 0 1.7h7a.85.85 0 0 0 0-1.7h-7zm0 3.4a.85.85 0 0 0 0 1.7h5a.85.85 0 0 0 0-1.7h-5z"
      />
    </svg>
  );
}

export function BookIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M2.6 5.2c2.8-.8 6.2-.4 8.7 1.1v11.6c-2.5-1.3-5.9-1.6-8.7-.9V5.2zm18.8 0c-2.8-.8-6.2-.4-8.7 1.1v11.6c2.5-1.3 5.9-1.6 8.7-.9V5.2zM2.3 18.6c3.1-.7 6.7-.3 9.7 1.2 3-1.5 6.6-1.9 9.7-1.2.4.1.7.5.6.9-.1.4-.5.7-.9.6-2.9-.6-6.2-.3-9.1 1.2a.8.8 0 0 1-.6 0c-2.9-1.5-6.2-1.8-9.1-1.2-.4.1-.8-.2-.9-.6-.1-.4.2-.8.6-.9z"
      />
    </svg>
  );
}

export function GearIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.3 2.4h3.4l.5 2.2c.5.1 1 .3 1.4.6l1.9-1.2 2.4 2.4-1.2 1.9c.3.4.5.9.6 1.4l2.2.5v3.4l-2.2.5c-.1.5-.3 1-.6 1.4l1.2 1.9-2.4 2.4-1.9-1.2c-.4.3-.9.5-1.4.6l-.5 2.2h-3.4l-.5-2.2c-.5-.1-1-.3-1.4-.6l-1.9 1.2-2.4-2.4 1.2-1.9c-.3-.4-.5-.9-.6-1.4l-2.2-.5v-3.4l2.2-.5c.1-.5.3-1 .6-1.4L4.1 6.4 6.5 4l1.9 1.2c.4-.3.9-.5 1.4-.6l.5-2.2zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"
      />
    </svg>
  );
}

export function BackArrowIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M19.5 10.6H9.2l3.9-3.9a1.1 1.1 0 0 0-1.6-1.6l-6.1 6.1a1.1 1.1 0 0 0 0 1.6l6.1 6.1a1.1 1.1 0 0 0 1.6-1.6l-3.9-3.9h10.3a1.4 1.4 0 0 0 0-2.8z" />
    </svg>
  );
}

export function QrCodeIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M3 3h7.2v7.2H3V3zm2 2v3.2h3.2V5H5zm8.8-2H21v7.2h-7.2V3zm2 2v3.2H19V5h-3.2zM3 13.8h7.2V21H3v-7.2zm2 2V19h3.2v-3.2H5z"
      />
      <path d="M13.8 13.8h2.6v2.6h-2.6v-2.6zm4.6 0H21v2.6h-2.6v-2.6zm-2.3 2.4h2.6v2.6h-2.6v-2.6zm-2.3 2.4h2.6V21h-2.6v-2.4zm4.6 0H21V21h-2.6v-2.4z" />
    </svg>
  );
}

export function CopyIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M5 15.2H4A1.5 1.5 0 0 1 2.5 13.7V4.3A1.5 1.5 0 0 1 4 2.8h9.4a1.5 1.5 0 0 1 1.5 1.5v1H9.5A2.5 2.5 0 0 0 7 7.8v7.4H5z" />
      <rect x="8.5" y="7" width="12.7" height="14.2" rx="2" />
    </svg>
  );
}

export function CrownIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M3.5 18.4h17v2.2h-17v-2.2zm0-2.4L2.3 7.2l5.3 4.1L12 4.2l4.4 7.1 5.3-4.1-1.2 8.8h-17zM12 10.6l-1.4 2.4h2.8L12 10.6z"
      />
    </svg>
  );
}

export function TrashIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M9 2.8h6l1 2h4.2v2.1H3.8V4.8H8l1-2z" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.8 8h12.4l-1 11.4a2 2 0 0 1-2 1.8H8.8a2 2 0 0 1-2-1.8L5.8 8zm3.3 2.8v7h1.6v-7H9.1zm2.9 0v7h1.6v-7H12zm2.9 0v7h1.6v-7h-1.6z"
      />
    </svg>
  );
}

export function HeroIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2c-.7 0-1.3.4-1.5 1-.3.1-.7.2-1 .3C6.6 4.4 4.8 7 4.8 10.2v4.7c0 2.7 1.6 5 4.1 6.1l2.4 1.1c.4.2 1 .2 1.4 0l2.4-1.1c2.5-1.1 4.1-3.4 4.1-6.1v-4.7c0-3.2-1.8-5.8-4.7-6.9-.3-.1-.7-.2-1-.3-.2-.6-.8-1-1.5-1zM7.4 9.6h9.2v1.9h-3.6v6.6h-2v-6.6H7.4V9.6zm.4 3.8h1.7v1.3H7.8v-1.3zm6.7 0h1.7v1.3h-1.7v-1.3z"
      />
    </svg>
  );
}

export function MonsterIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M4.2 3c1.8.5 3.4 1.7 4.3 3.2a7.4 7.4 0 0 1 7 0C16.4 4.7 18 3.5 19.8 3c-.3 2.1-.9 3.8-1.9 5.1.5 1.1.8 2.3.8 3.6 0 4.5-3 8.1-6.7 9-3.7-.9-6.7-4.5-6.7-9 0-1.3.3-2.5.8-3.6C5.1 6.8 4.5 5.1 4.2 3zm3.3 7.1l3.3 1.5-2.5 1.6c-.7-.8-1-1.9-.8-3.1zm9 0c.2 1.2-.1 2.3-.8 3.1l-2.5-1.6 3.3-1.5zm-8.3 5.1h1.2l.8 1.5.8-1.5h2l.8 1.5.8-1.5h1.2c-.3 1.9-1.8 3.1-3.8 3.1s-3.5-1.2-3.8-3.1z"
      />
    </svg>
  );
}

export function PowerIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2L4 5.2v6.1c0 5.1 3.4 9.6 8 11.1 4.6-1.5 8-6 8-11.1V5.2L12 2zm0 1.8l6.2 2.5v5c0 4.2-2.7 7.9-6.2 9.3-3.5-1.4-6.2-5.1-6.2-9.3v-5L12 3.8zm0 1.1L6.9 7v4.3c0 3.5 2.2 6.6 5.1 7.9 2.9-1.3 5.1-4.4 5.1-7.9V7L12 4.9zM9.2 8.4c-.6 0-1.1.5-1.1 1.1v3.2c0 1.5 1.1 2.7 2.5 2.9h2.8c1.4-.2 2.5-1.4 2.5-2.9v-2.4c0-.6-.5-1.1-1.1-1.1-.4 0-.7.2-.9.5v-.7c0-.6-.5-1.1-1.1-1.1-.4 0-.7.2-.9.5-.2-.3-.5-.5-.9-.5-.4 0-.7.2-.9.5-.1-.3-.5-.6-.9-.6z"
      />
    </svg>
  );
}

export const ShieldIcon = PowerIcon;

export function SwordsIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M19.8 3.2l-4.4.7-6.9 6.9-1.8-1.8-1.5 1.5 2.1 2.1-3.6 3.6 2 2 3.6-3.6 2.1 2.1 1.5-1.5-1.8-1.8 6.9-6.9.8-4.3z" />
      <path d="M4.2 3.2l4.4.7 2.9 2.9-2 2L7 6.3 6.3 7l2.5 2.5-2 2-2.9-2.9-.7-5.4zm10.5 10.5l2-2 3.6 3.6-2 2-1.1-1.1-1.6 1.6-1.5-1.5 1.6-1.6-1-1z" />
    </svg>
  );
}

export function HelperIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.4L4.4 5.5v6c0 4.9 3.2 9.2 7.6 10.6 4.4-1.4 7.6-5.7 7.6-10.6v-6L12 2.4zm-1.1 5.4h2.2v3.1h3.1v2.2h-3.1v3.1h-2.2v-3.1H7.8v-2.2h3.1V7.8z"
      />
    </svg>
  );
}

export function CurseIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.4C7.5 2.4 4.1 5.6 4.1 9.8c0 2.4 1.1 4.4 2.8 5.7v3.3c0 .9.7 1.6 1.6 1.6h7c.9 0 1.6-.7 1.6-1.6v-3.3c1.7-1.3 2.8-3.3 2.8-5.7 0-4.2-3.4-7.4-7.9-7.4zm.7 1l-2 3 1.5.7-1.6 2.5 1.1.5 2-3.1-1.5-.7 1.6-2.4-1.1-.5zM8.5 10.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zm7 0a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zm-3.5 3.2l-1.1 1.8h2.2L12 13.7zm-2.8 3.6h1.2v2.4H9.2v-2.4zm2.2 0h1.2v2.4h-1.2v-2.4zm2.2 0h1.2v2.4h-1.2v-2.4z"
      />
    </svg>
  );
}

export function WarningIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 3L2 20.2h20L12 3zm-1.1 6.4h2.2v5.6h-2.2V9.4zm0 7.1h2.2v2.1h-2.2v-2.1z"
      />
    </svg>
  );
}

export function DiceIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.2 3.2h13.6a2 2 0 0 1 2 2v13.6a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V5.2a2 2 0 0 1 2-2zm2.6 4.1a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1zm8.4 0a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1zM12 10.45a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1zm-4.2 3.15a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1zm8.4 0a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1z"
      />
    </svg>
  );
}

export function ClockIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 0 0 0-18.4zm-1 4.6h2.1v4.7l3.3 2-1.1 1.7-4.3-2.6V7.4z"
      />
    </svg>
  );
}

export function PauseIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <rect x="5.8" y="4.3" width="4.7" height="15.4" rx="1.2" />
      <rect x="13.5" y="4.3" width="4.7" height="15.4" rx="1.2" />
    </svg>
  );
}

export function MaleIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.8 3.8h6.4v6.4h-2.3V7.7l-3.4 3.4a5.9 5.9 0 1 1-1.6-1.6l3.4-3.4h-2.5V3.8zm-4.1 6.9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"
      />
    </svg>
  );
}

export function FemaleIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 3.3a5.6 5.6 0 0 0-1.1 11.1v2.1H8.1v2.3h2.8v2.4h2.2v-2.4h2.8v-2.3h-2.8v-2.1A5.6 5.6 0 0 0 12 3.3zm0 2.4a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z"
      />
    </svg>
  );
}

export function UsersIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7.5 1a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM9 13c-3.4 0-6.2 1.8-6.2 4.6v1.6h12.4v-1.6c0-2.8-2.8-4.6-6.2-4.6zm7.5.8c-.6 0-1.2.1-1.7.3 1.1 1 1.7 2.2 1.7 3.5v1.6h4.7v-1.5c0-2.2-2.1-3.9-4.7-3.9z" />
    </svg>
  );
}

export function CloseIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M18.4 5.6a1.1 1.1 0 0 0-1.5 0L12 10.5 7.1 5.6a1.1 1.1 0 0 0-1.5 1.5l4.9 4.9-4.9 4.9a1.1 1.1 0 1 0 1.5 1.5l4.9-4.9 4.9 4.9a1.1 1.1 0 0 0 1.5-1.5L13.5 12l4.9-4.9a1.1 1.1 0 0 0 0-1.5z" />
    </svg>
  );
}

export function SearchIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.5 3.8a6.7 6.7 0 1 0 4.2 11.9l4.4 4.4a1.25 1.25 0 0 0 1.8-1.8l-4.4-4.4A6.7 6.7 0 0 0 10.5 3.8zm-4.3 6.7a4.3 4.3 0 1 1 8.6 0 4.3 4.3 0 0 1-8.6 0z"
      />
    </svg>
  );
}

export function ChevronRightIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M9.1 5.2a1.25 1.25 0 0 0 0 1.8l5 5-5 5a1.25 1.25 0 1 0 1.8 1.8l5.8-5.9a1.25 1.25 0 0 0 0-1.8L10.9 5.2a1.25 1.25 0 0 0-1.8 0z" />
    </svg>
  );
}

export function PlusIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M12 4.3a1.35 1.35 0 0 0-1.35 1.35v5H5.65a1.35 1.35 0 1 0 0 2.7h5v5a1.35 1.35 0 1 0 2.7 0v-5h5a1.35 1.35 0 1 0 0-2.7h-5v-5A1.35 1.35 0 0 0 12 4.3z" />
    </svg>
  );
}

export function MinusIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M5.3 10.65a1.35 1.35 0 1 0 0 2.7h13.4a1.35 1.35 0 1 0 0-2.7H5.3z" />
    </svg>
  );
}

/** Иконка уровня: уверенная стрелка вверх в плотном силуэтном стиле. */
export function LevelIcon({ size = 24, className, title }: TavernIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      {...iconA11yProps(title)}
    >
      <path d="M12 3.2c-.35 0-.68.14-.92.39l-6.4 6.6c-.76.78-.2 2.06.88 2.06H8.8v7.35c0 .66.54 1.2 1.2 1.2h4c.66 0 1.2-.54 1.2-1.2v-7.35h3.24c1.08 0 1.64-1.28.88-2.06l-6.4-6.6a1.28 1.28 0 0 0-.92-.39z" />
    </svg>
  );
}

export interface GoldDividerProps {
  className?: string;
}

export function GoldDivider({ className }: GoldDividerProps) {
  const gradId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 320 12"
      width="100%"
      height="12"
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--tavern-gold, #DEAD6E)" stopOpacity="0" />
          <stop offset="22%" stopColor="var(--tavern-gold, #DEAD6E)" stopOpacity="0.85" />
          <stop offset="50%" stopColor="var(--tavern-gold, #DEAD6E)" stopOpacity="1" />
          <stop offset="78%" stopColor="var(--tavern-gold, #DEAD6E)" stopOpacity="0.85" />
          <stop offset="100%" stopColor="var(--tavern-gold, #DEAD6E)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="0" y="5.25" width="320" height="1.5" fill={`url(#${gradId})`} />
      <polygon points="160,1 165,6 160,11 155,6" fill="var(--tavern-gold, #DEAD6E)" />
      <polygon points="160,3.5 162.5,6 160,8.5 157.5,6" fill="var(--tavern-wood, #341D19)" />
    </svg>
  );
}
