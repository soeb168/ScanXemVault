import { useState } from 'react';
import type { ChartPoint } from '../types/explorer';
import { formatNumber, formatXem } from '../utils/format';

interface ThroughputChartProps {
  points: ChartPoint[];
  onSelectBlock: (height: number) => void;
}

export function ThroughputChart({ points, onSelectBlock }: ThroughputChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="h-36 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Memuat grafik aktivitas blok…
      </div>
    );
  }

  const maxTx = Math.max(4, ...points.map((p) => p.txCount));
  const maxVol = Math.max(100, ...points.map((p) => p.volumeXem));
  const width = 760;
  const height = 140;
  const padTop = 14;
  const padBottom = 22;
  const padX = 12;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;
  const step = chartW / Math.max(1, points.length);
  const barW = Math.max(8, Math.min(22, step * 0.52));

  const linePath = points
    .map((pt, i) => {
      const cx = padX + i * step + step / 2;
      const cy = padTop + chartH - (pt.volumeXem / maxVol) * (chartH * 0.9);
      return `${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  const hovered = hoveredIndex !== null ? points[hoveredIndex] : null;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Aktivitas Transaksi per Blok
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {points.length} blok terakhir · Batang: jumlah transaksi · Garis: volume XEM
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 min-h-[18px]">
          {hovered ? (
            <span>
              Blok #{formatNumber(hovered.height)} · {hovered.txCount} tx ·{' '}
              {formatXem(hovered.volumeXem)} XEM
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              Arahkan atau klik batang untuk membuka blok
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-36 overflow-visible"
        role="img"
        aria-label="Grafik aktivitas transaksi dan volume XEM per blok"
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
          const barH = Math.max(4, (pt.txCount / maxTx) * chartH);
          const x = padX + i * step + (step - barW) / 2;
          const y = padTop + chartH - barH;
          const isHovered = hoveredIndex === i;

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
                rx={2}
                className={
                  isHovered
                    ? 'fill-teal-500 dark:fill-teal-400 transition-colors'
                    : 'fill-teal-600/35 dark:fill-teal-400/30 transition-colors'
                }
              />
              {(i === 0 || i === points.length - 1 || i % 5 === 0) && (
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

        <path
          d={linePath}
          fill="none"
          className="stroke-amber-600 dark:stroke-amber-400 pointer-events-none"
          strokeWidth={1.75}
          strokeLinejoin="round"
        />

        {hoveredIndex !== null && points[hoveredIndex] && (
          <circle
            cx={padX + hoveredIndex * step + step / 2}
            cy={
              padTop +
              chartH -
              (points[hoveredIndex].volumeXem / maxVol) * (chartH * 0.9)
            }
            r={3.5}
            className="fill-amber-500 stroke-white dark:fill-amber-300 dark:stroke-slate-900 pointer-events-none"
            strokeWidth={1.5}
          />
        )}
      </svg>
    </div>
  );
}
