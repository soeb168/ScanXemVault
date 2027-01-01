import { useMemo, useState } from 'react';
import { Check, Coffee, Copy, QrCode, X } from 'lucide-react';
import type { CoffeeConfig } from '../types/explorer';
import { copyToClipboard, shortAddress } from '../utils/format';

export function DeterministicQr({
  seed,
  sizeClass = 'w-28 h-28',
  label = 'Kode QR dukungan kopi',
}: {
  seed: string;
  sizeClass?: string;
  label?: string;
}) {
  const size = 21;
  const cells = useMemo(() => {
    const grid: boolean[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => false),
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = isBorder || isCore;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= size - 8;
        const inBottomLeft = r >= size - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = Math.abs(hash) % 10 < 5;
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={`${sizeClass} rounded-lg bg-white p-2 border border-slate-200 dark:border-slate-700 shrink-0`}
      role="img"
      aria-label={label}
    >
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width={1}
              height={1}
              className="fill-slate-900"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

interface TraktirKopiCardProps {
  config: CoffeeConfig;
}

export function TraktirKopiCard({ config }: TraktirKopiCardProps) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(config.address);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section
      id="traktir-kopi"
      aria-label="Traktir Kopi"
      className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Coffee
            className="w-3.5 h-3.5 text-teal-700 dark:text-amber-400 shrink-0"
            strokeWidth={1.9}
          />
          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
            Traktir Kopi
          </span>
          <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
            · {config.network}
          </span>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <code
            title={config.address}
            className="text-[11px] font-mono text-slate-600 dark:text-slate-400 select-all whitespace-nowrap"
          >
            {shortAddress(config.address, 6, 4)}
          </code>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-amber-400"
            aria-label="Salin alamat XEM"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>Disalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Salin</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowQr((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-amber-400"
            aria-expanded={showQr}
            aria-label={showQr ? 'Tutup kode QR' : 'Tampilkan kode QR'}
          >
            {showQr ? <X className="w-3 h-3" /> : <QrCode className="w-3 h-3" />}
            <span>QR</span>
          </button>
        </div>
      </div>

      {showQr && (
        <div className="flex items-center gap-3 px-3.5 py-2.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#070B14]/60">
          <DeterministicQr
            seed={`${config.address}:25`}
            sizeClass="w-16 h-16"
            label={`Kode QR alamat XEM ${config.label}`}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Alamat dukungan {config.label} ({config.network})
            </p>
            <code className="block text-[11px] font-mono text-slate-800 dark:text-slate-200 break-all select-all leading-snug">
              {config.address}
            </code>
          </div>
        </div>
      )}
    </section>
  );
}
