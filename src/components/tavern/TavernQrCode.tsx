import { useMemo } from "react";
import QRCode from "qrcode";

export type TavernQrCodeProps = {
  value: string;
  size?: number;
  label?: string;
  className?: string;
};

export function TavernQrCode({
  value,
  size = 184,
  label = "QR-код приглашения",
  className,
}: TavernQrCodeProps) {
  const { total, pathData } = useMemo(() => {
    const qr = QRCode.create(value || " ", { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const margin = 2;
    const totalModules = count + margin * 2;
    const parts: string[] = [];

    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
        }
      }
    }

    return {
      total: totalModules,
      pathData: parts.join(""),
    };
  }, [value]);

  const frameClass = ["tavern-qr-frame", className].filter(Boolean).join(" ");

  return (
    <div className={frameClass}>
      <svg
        className="tavern-qr-svg"
        viewBox={`0 0 ${total} ${total}`}
        width={size}
        height={size}
        role="img"
        aria-label={label}
        shapeRendering="crispEdges"
      >
        <rect width={total} height={total} fill="#F5E9D3" />
        <path d={pathData} fill="#341D19" />
      </svg>
    </div>
  );
}
