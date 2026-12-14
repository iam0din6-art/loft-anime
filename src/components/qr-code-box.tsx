'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodeBox({
  value,
  size = 136,
  label,
  className = ''
}: {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    if (!value) {
      setSvg('');
      return;
    }
    let alive = true;
    QRCode.toString(value, {
      type: 'svg',
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#090b12',
        light: '#ffffff'
      }
    })
      .then((out: string) => {
        if (alive) setSvg(out);
      })
      .catch(() => {
        if (alive) setSvg('');
      });
    return () => {
      alive = false;
    };
  }, [value, size]);

  if (!svg) return null;

  return (
    <div
      className={`inline-flex flex-col items-center gap-1.5 rounded-xl border border-line/20 bg-white p-2.5 text-[#090b12] shadow-md ${className}`}
      aria-label={label}
    >
      <div
        className="overflow-hidden rounded"
        style={{ width: size, height: size }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {label && <span className="max-w-[140px] truncate text-center text-[10px] font-bold text-slate-600">{label}</span>}
    </div>
  );
}
