"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCode({ value, size = 240, label }: { value: string; size?: number; label?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { errorCorrectionLevel: "M", margin: 1, width: size * 2 })
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [value, size]);
  return (
    <figure className="qr">
      {src ? <img src={src} width={size} height={size} alt={label ?? value} /> : <div className="qr-empty" style={{ width: size, height: size }} />}
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}
