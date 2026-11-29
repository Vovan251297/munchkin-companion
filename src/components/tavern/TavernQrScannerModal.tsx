import { useEffect, useRef, useState } from "react";
import { registerNativeBackHandler } from "../../net";
import { startCameraQrScan, type ParsedQrInvite, type QrScanErrorCode } from "../../net/qrScanner";
import { CloseIcon } from "./icons";
import { ParchmentCard } from "./ParchmentCard";
import { TavernButton } from "./TavernButton";

export type TavernQrScannerModalProps = {
  open: boolean;
  onClose: () => void;
  onInvite: (invite: ParsedQrInvite) => void;
};

function formatScanError(code: QrScanErrorCode): string {
  switch (code) {
    case "permission_denied":
      return "Нет доступа к камере. Разрешите доступ в настройках Android или введите адрес вручную.";
    case "camera_unavailable":
      return "Камера недоступна или занята другим приложением. Введите адрес комнаты вручную.";
    case "unsupported":
      return "Камера не поддерживается в этом браузере. Введите адрес комнаты вручную.";
    default:
      return "Не удалось запустить камеру. Введите адрес комнаты вручную.";
  }
}

export function TavernQrScannerModal({ open, onClose, onInvite }: TavernQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onInviteRef = useRef(onInvite);
  onInviteRef.current = onInvite;

  const [errorText, setErrorText] = useState<string | null>(null);
  const [invalidHint, setInvalidHint] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const unregisterBack = registerNativeBackHandler(() => {
      onClose();
      return true;
    });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      unregisterBack();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setErrorText(null);
      setInvalidHint(null);
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let activeSession: { stop: () => void } | null = null;
    setErrorText(null);
    setInvalidHint(null);

    void startCameraQrScan({
      video,
      onInvite: (invite) => {
        if (cancelled) return;
        activeSession?.stop();
        onInviteRef.current(invite);
      },
      onInvalidQr: () => {
        if (cancelled) return;
        setInvalidHint("Это не QR-код комнаты Манчкин");
      },
      onError: (code) => {
        if (cancelled) return;
        setErrorText(formatScanError(code));
      },
    }).then((session) => {
      if (cancelled) {
        session.stop();
        return;
      }
      activeSession = session;
    });

    return () => {
      cancelled = true;
      activeSession?.stop();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="tavern-modal-backdrop tavern-qr-scanner-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="tavern-modal-dialog tavern-qr-scanner-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Сканирование QR-кода"
      >
        <ParchmentCard className="tavern-modal-card">
          <div className="tavern-modal-body">
            <div className="tavern-modal-head">
              <div className="tavern-modal-title-wrap">
                <h2 className="tavern-modal-title">Сканирование QR-кода</h2>
              </div>
              <button
                type="button"
                className="tavern-modal-close"
                aria-label="Закрыть сканер"
                onClick={onClose}
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="tavern-qr-scanner-frame">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="tavern-qr-scanner-video"
              />
              <span className="tavern-qr-scanner-corner tavern-qr-scanner-corner--tl" aria-hidden="true" />
              <span className="tavern-qr-scanner-corner tavern-qr-scanner-corner--tr" aria-hidden="true" />
              <span className="tavern-qr-scanner-corner tavern-qr-scanner-corner--bl" aria-hidden="true" />
              <span className="tavern-qr-scanner-corner tavern-qr-scanner-corner--br" aria-hidden="true" />
              {!errorText && <span className="tavern-qr-scanner-line" aria-hidden="true" />}

              {errorText && (
                <div className="tavern-qr-scanner-error" role="alert">
                  {errorText}
                </div>
              )}
            </div>

            {!errorText && invalidHint ? (
              <p className="tavern-qr-scanner-warn" role="status">
                {invalidHint}
              </p>
            ) : (
              !errorText && (
                <p className="tavern-qr-scanner-hint">
                  Наведите камеру на QR-код комнаты на экране хоста
                </p>
              )
            )}

            <TavernButton variant="parchment" size="action" fullWidth onClick={onClose}>
              Закрыть
            </TavernButton>
          </div>
        </ParchmentCard>
      </div>
    </div>
  );
}
