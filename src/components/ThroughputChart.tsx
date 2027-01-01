import { useState } from 'react';
import type { ChartPoint } from '../types/explorer';
import { formatNumber, formatXem } from '../utils/format';

type ChartMetric = 'combined' | 'tx' | 'volume' | 'fee';

interface ThroughputChartProps {
  points: ChartPoint[];
  onSelectBlock: (height: number) => void;
}

const METRIC_OPTIONS: Array<{ value: ChartMetric; label: string }> = [
  { value: 'combined', label: 'Tx & Volume' },
  { value: 'tx', label: 'Transaksi' },
  { value: 'volume', label: 'Volume XEM' },
  { value: 'fee', label: 'Biaya Blok' },
];

export function ThroughputChart({ points, onSelectBlock }: ThroughputChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [metric, setMetric] = useState<ChartMetric>('combined');

  if (points.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Memuat grafik aktivitas blok…
      </div>
    );
  }

  const maxTx = Math.max(4, ...points.map((p) => p.txCount));
  const maxVol = Math.max(100, ...points.map((p) => p.volumeXem));
  const maxFee = Math.max(0.5, ...points.map((p) => p.feeXem));

  const totalTx = points.reduce((sum, p) => sum + p.txCount, 0);
  const totalVol = points.reduce((sum, p) => sum + p.volumeXem, 0);
  const totalFee = points.reduce((sum, p) => sum + p.feeXem, 0);

  const width = 920;
  const height = 164;
  const padTop = 16;
  const padBottom = 24;
  const padX = 14;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;
  const step = chartW / Math.max(1, points.length);
  const barW = Math.max(10, Math.min(28, step * 0.56));

  const getBarValue = (pt: ChartPoint) => {
    if (metric === 'volume') return pt.volumeXem / maxVol;
    if (metric === 'fee') return pt.feeXem / maxFee;
    return pt.txCount / maxTx;
  };

  const linePath = points
    .map((pt, i) => {
      const cx = padX + i * step + step / 2;
      const ratio = metric === 'fee' ? pt.feeXem / maxFee : pt.volumeXem / maxVol;
      const cy = padTop + chartH - ratio * (chartH * 0.9);
      return `${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  const hovered = hoveredIndex !== null ? points[hoveredIndex] : null;

  return (
    <div className="relative space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white font-display">
            Grafik Aktivitas Jaringan NEM
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {points.length} blok terakhir · Total {formatNumber(totalTx)} tx · {formatXem(totalVol, 0)} XEM · Biaya {formatXem(totalFee, 4)} XEM
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          {METRIC_OPTIONS.map((opt) => {
            const active = metric === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMetric(opt.value)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 min-h-[18px]">
        {hovered ? (
          <span>
            Blok #{formatNumber(hovered.height)} · {hovered.txCount} tx ·{' '}
            {formatXem(hovered.volumeXem)} XEM · Biaya {formatXem(hovered.feeXem, 4)} XEM
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            Arahkan kursor atau klik batang untuk membuka detail blok
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 overflow-visible"
        role="img"
        aria-label="Grafik aktivitas transaksi, volume XEM, dan biaya per blok"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + chartH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth={1}
              strokeDasharray={frac === 0 ? undefined : '3 3'}
            />
          );
        })}

        {points.map((pt, i) => {
          const ratio = Math.min(1, Math.max(0.04, getBarValue(pt)));
          const barH = Math.max(5, ratio * chartH);
          const x = padX + i * step + (step - barW) / 2;
          const y = padTop + chartH - barH;
          const isHovered = hoveredIndex === i;

          const barColor =
            metric === 'volume'
              ? isHovered
                ? 'fill-amber-500 dark:fill-amber-400'
                : 'fill-amber-500/35 dark:fill-amber-400/30'
              : metric === 'fee'
                ? isHovered
                  ? 'fill-sky-500 dark:fill-sky-400'
                  : 'fill-sky-500/35 dark:fill-sky-400/30'
                : isHovered
                  ? 'fill-teal-500 dark:fill-teal-400'
                  : 'fill-teal-600/35 dark:fill-teal-400/30';

          return (
            <g
              key={pt.height}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
              onClick={() => onSelectBlock(pt.height)}
            >
              <rect
                x={padX + i * step}
                y={padTop}
                width={step}
                height={chartH + padBottom}
                fill="transparent"
              />
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={2.5}
                className={`${barColor} transition-colors`}
              />
              {(i === 0 || i === points.length - 1 || i % 4 === 0) && (
                <text
                  x={padX + i * step + step / 2}
                  y={height - 4}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  #{pt.height.toString().slice(-4)}
                </text>
              )}
            </g>
          );
        })}

        {(metric === 'combined' || metric === 'volume') && (
          <path
            d={linePath}
            fill="none"
            className="stroke-amber-600 dark:stroke-amber-400 pointer-events-none"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}

        {hoveredIndex !== null &&
          points[hoveredIndex] &&
          (metric === 'combined' || metric === 'volume') && (
            <circle
              cx={padX + hoveredIndex * step + step / 2}
              cy={
                padTop +
                chartH -
                (points[hoveredIndex].volumeXem / maxVol) * (chartH * 0.9)
              }
              r={4}
              className="fill-amber-500 stroke-white dark:fill-amber-300 dark:stroke-slate-900 pointer-events-none"
              strokeWidth={1.75}
            />
          )}
      </svg>
    </div>
  );
}
