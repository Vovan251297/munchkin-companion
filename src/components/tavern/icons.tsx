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
      <path d="M7.2 4.8C6.4 4.3 5.5 4.9 5.5 5.8v12.4c0 .9.9 1.5 1.7 1l11.4-6.2c.8-.4.8-1.6 0-2L7.2 4.8z" />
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
      <path
        d="M3.5 9.2a12.2 12.2 0 0 1 17 0M6.2 12.2a8.4 8.4 0 0 1 11.6 0M8.9 15.2a4.6 4.6 0 0 1 6.2 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="12" cy="18.4" r="1.6" />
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
        d="M7.5 4h11A2.5 2.5 0 0 1 21 6.5v1a1.5 1.5 0 0 1-1.5 1.5H18v8.5A2.5 2.5 0 0 1 15.5 20H5.5A2.5 2.5 0 0 1 3 17.5v-1A1.5 1.5 0 0 1 4.5 15H6V6.5A2.5 2.5 0 0 1 7.5 4zm1 4.5a.75.75 0 0 0 0 1.5h7a.75.75 0 0 0 0-1.5h-7zm0 3.25a.75.75 0 0 0 0 1.5h7a.75.75 0 0 0 0-1.5h-7zm0 3.25a.75.75 0 0 0 0 1.5h5a.75.75 0 0 0 0-1.5h-5z"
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
      <path d="M3 5.5c2.6-.7 5.8-.4 8.2 1v11.7c-2.4-1.3-5.6-1.5-8.2-.9V5.5zm18 0c-2.6-.7-5.8-.4-8.2 1v11.7c2.4-1.3 5.6-1.5 8.2-.9V5.5z" />
      <path
        d="M2.8 18.6c3-.7 6.4-.4 9.2 1 2.8-1.4 6.2-1.7 9.2-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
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
        d="M10.4 2.5h3.2l.5 2.2c.5.1 1 .3 1.4.6l1.9-1.2 2.3 2.3-1.2 1.9c.3.4.5.9.6 1.4l2.2.5v3.2l-2.2.5c-.1.5-.3 1-.6 1.4l1.2 1.9-2.3 2.3-1.9-1.2c-.4.3-.9.5-1.4.6l-.5 2.2h-3.2l-.5-2.2c-.5-.1-1-.3-1.4-.6l-1.9 1.2-2.3-2.3 1.2-1.9c-.3-.4-.5-.9-.6-1.4l-2.2-.5v-3.2l2.2-.5c.1-.5.3-1 .6-1.4L4.3 6.4l2.3-2.3 1.9 1.2c.4-.3.9-.5 1.4-.6l.5-2.2zM12 8.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z"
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
        d="M3 3h7v7H3V3zm2 2v3h3V5H5zm9-2h7v7h-7V3zm2 2v3h3V5h-3zM3 14h7v7H3v-7zm2 2v3h3v-3H5z"
      />
      <path d="M14 14h2.5v2.5H14V14zm4.5 0H21v2.5h-2.5V14zM16.5 16.5H19V19h-2.5v-2.5zM14 19h2.5v2H14v-2zm4.5 0H21v2h-2.5v-2z" />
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
      <path d="M5 15H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 3h9a1.5 1.5 0 0 1 1.5 1.5v1H9.5A2.5 2.5 0 0 0 7 8v7H5z" />
      <rect x="8.5" y="7" width="12.5" height="14" rx="2" />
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
      <path d="M3.5 18.5h17v2h-17v-2zm0-2.5L2.5 7l5.2 4.2L12 4.5l4.3 6.7L21.5 7l-1 9h-17z" />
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
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2z" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6 8h12l-1 11.5a2 2 0 0 1-2 1.8H9a2 2 0 0 1-2-1.8L6 8zm3.75 3v6.5h1.5V11h-1.5zm3 0v6.5h1.5V11h-1.5z"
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
      <path d="M12 3a4.2 4.2 0 0 1 4.2 4.2c0 1.7-1 3.2-2.4 3.8v1.1c3.2.7 5.7 3.3 5.7 6.9v1.5H4.5V19c0-3.6 2.5-6.2 5.7-6.9V11c-1.4-.6-2.4-2.1-2.4-3.8A4.2 4.2 0 0 1 12 3z" />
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
        d="M4.5 3.5c1.6.5 3.1 1.6 4 3a7.2 7.2 0 0 1 7 0c.9-1.4 2.4-2.5 4-3-.3 2-.9 3.6-1.8 4.9.5 1 .8 2.2.8 3.5 0 4.3-2.9 7.8-6.5 8.6-3.6-.8-6.5-4.3-6.5-8.6 0-1.3.3-2.5.8-3.5-.9-1.3-1.5-2.9-1.8-4.9zm4.2 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6.6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-5.3 5.2h4l-.8 1.6h-2.4l-.8-1.6z"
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
        d="M12 2.5L4.5 5.6v5.9c0 4.8 3.2 9.1 7.5 10.5 4.3-1.4 7.5-5.7 7.5-10.5V5.6L12 2.5zm-2.8 6.2c-.7 0-1.2.5-1.2 1.2v3.3c0 1.4 1 2.6 2.4 2.8h3.2c1.4-.2 2.4-1.4 2.4-2.8v-2.4c0-.6-.5-1.1-1.1-1.1-.4 0-.7.2-.9.5v-.7c0-.6-.5-1.1-1.1-1.1-.4 0-.8.2-1 .5-.2-.3-.5-.5-.9-.5-.4 0-.8.2-1 .5-.1-.4-.4-.7-.8-.7z"
      />
    </svg>
  );
}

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
      <path d="M19.5 3.5l-4.2.7-6.8 6.8-1.8-1.8-1.4 1.4 2.1 2.1-3.4 3.4 1.9 1.9 3.4-3.4 2.1 2.1 1.4-1.4-1.8-1.8 6.8-6.8.7-4.2z" />
      <path d="M4.5 3.5l4.2.7 2.8 2.8-1.9 1.9L7.2 6.5 6.5 7.2l2.4 2.4-1.9 1.9-2.8-2.8-.7-5.2zm10.2 10.2l1.9-1.9 3.4 3.4-1.9 1.9-1.1-1.1-1.6 1.6-1.4-1.4 1.6-1.6-0.9-0.9z" />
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
        d="M12 2.5L4.5 5.6v5.9c0 4.8 3.2 9.1 7.5 10.5 4.3-1.4 7.5-5.7 7.5-10.5V5.6L12 2.5zm-1 5.5h2v3h3v2h-3v3h-2v-3H8v-2h3V8z"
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
        d="M12 5C6.8 5 2.7 8.4 1.5 12c1.2 3.6 5.3 7 10.5 7s9.3-3.4 10.5-7C21.3 8.4 17.2 5 12 5zm0 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z"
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
        d="M12 3.2L2.2 20h19.6L12 3.2zm-1 6.3h2v5.5h-2V9.5zm0 7h2v2h-2v-2z"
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
        d="M5.5 3.5h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zm2.5 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-4 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-4 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"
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
        d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 4.5h2v4.6l3.2 1.9-1 1.7-4.2-2.5V7.5z"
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
      <rect x="6" y="4.5" width="4.5" height="15" rx="1.2" />
      <rect x="13.5" y="4.5" width="4.5" height="15" rx="1.2" />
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
        d="M14 4h6v6h-2.2V7.7l-3.3 3.3a5.8 5.8 0 1 1-1.5-1.5l3.3-3.3H14V4zm-4.2 6.8a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"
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
        d="M12 3.5a5.5 5.5 0 0 0-1.1 10.9v2.1H8.2v2.2h2.7V21h2.2v-2.3h2.7v-2.2h-2.7v-2.1A5.5 5.5 0 0 0 12 3.5zm0 2.3a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z"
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
      <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7.5 1a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM9 13c-3.3 0-6 1.8-6 4.5V19h12v-1.5c0-2.7-2.7-4.5-6-4.5zm7.5.8c-.6 0-1.2.1-1.7.2 1.1 1 1.7 2.2 1.7 3.5V19H21v-1.3c0-2.2-2-3.9-4.5-3.9z" />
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
      <path d="M18.3 5.7a1 1 0 0 0-1.4 0L12 10.6 7.1 5.7a1 1 0 0 0-1.4 1.4l4.9 4.9-4.9 4.9a1 1 0 1 0 1.4 1.4l4.9-4.9 4.9 4.9a1 1 0 0 0 1.4-1.4L13.4 12l4.9-4.9a1 1 0 0 0 0-1.4z" />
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
        d="M10.5 4a6.5 6.5 0 1 0 4.1 11.5l4.4 4.4a1.2 1.2 0 0 0 1.7-1.7l-4.4-4.4A6.5 6.5 0 0 0 10.5 4zm-4.2 6.5a4.2 4.2 0 1 1 8.4 0 4.2 4.2 0 0 1-8.4 0z"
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
      <path d="M9.2 5.3a1.2 1.2 0 0 0 0 1.7L14.2 12l-5 5a1.2 1.2 0 1 0 1.7 1.7l5.8-5.8a1.2 1.2 0 0 0 0-1.7l-5.8-5.9a1.2 1.2 0 0 0-1.7 0z" />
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
      <path d="M12 4.5a1.3 1.3 0 0 0-1.3 1.3v4.9H5.8a1.3 1.3 0 1 0 0 2.6h4.9v4.9a1.3 1.3 0 1 0 2.6 0v-4.9h4.9a1.3 1.3 0 1 0 0-2.6h-4.9V5.8A1.3 1.3 0 0 0 12 4.5z" />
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
      <path d="M5.5 10.7a1.3 1.3 0 1 0 0 2.6h13a1.3 1.3 0 1 0 0-2.6h-13z" />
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
