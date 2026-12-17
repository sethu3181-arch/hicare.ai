import { useState } from 'react';

export interface TrendPoint {
  label: string;
  value: number;
  unit: string;
  source: string;
  status?: string;
}

interface TrendChartProps {
  title: string;
  subtitle?: string;
  points: TrendPoint[];
  accentColor?: string;
  referenceBand?: { min: number; max: number; label: string };
  height?: number;
}

export function TrendChart({
  title,
  subtitle,
  points,
  accentColor = '#10b981',
  referenceBand,
  height = 190,
}: TrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-emerald-50">{title}</h3>
            {subtitle && <p className="text-xs text-emerald-300/60 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-emerald-500/20 bg-black/25 text-xs text-emerald-300/60">
          Connect a wearable or import verified health measurements to view trend telemetry.
        </div>
      </div>
    );
  }

  const width = 620;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = points.map((p) => p.value);
  const rawMin = Math.min(...vals, referenceBand ? referenceBand.min : Infinity);
  const rawMax = Math.max(...vals, referenceBand ? referenceBand.max : -Infinity);
  const span = Math.max(1, rawMax - rawMin);
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;

  const getX = (idx: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - ((val - yMin) / (yMax - yMin)) * plotH;

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.value).toFixed(1)}`)
    .join(' ');
  const areaD = `${pathD} L ${getX(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;
  const yTicks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-emerald-50">{title}</h3>
          {subtitle && <p className="text-xs text-emerald-300/60 mt-0.5">{subtitle}</p>}
        </div>
        {hovered ? (
          <div className="text-right text-xs font-mono-tabular text-emerald-200">
            <span className="font-semibold">{hovered.value} {hovered.unit}</span>
            <span className="text-emerald-300/60 mx-1.5">·</span>
            <span className="text-emerald-300/80">{hovered.label}</span>
          </div>
        ) : (
          referenceBand && (
            <span className="text-xs font-mono-tabular text-emerald-300/70">
              Target: {referenceBand.label}
            </span>
          )
        )}
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
          <defs>
            <linearGradient id={`grad-${title.replace(/\s+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {referenceBand && (
            <rect
              x={padL}
              y={Math.max(padT, getY(referenceBand.max))}
              width={plotW}
              height={Math.max(
                2,
                Math.min(padT + plotH, getY(referenceBand.min)) -
                  Math.max(padT, getY(referenceBand.max)),
              )}
              fill="rgba(16, 185, 129, 0.08)"
              stroke="rgba(16, 185, 129, 0.2)"
              strokeDasharray="4 4"
            />
          )}

          {yTicks.map((tick, i) => {
            const y = getY(tick);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="rgba(16, 185, 129, 0.12)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="rgba(167, 243, 208, 0.55)"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {Math.round(tick)}
                </text>
              </g>
            );
          })}

          {points.length > 1 && (
            <path d={areaD} fill={`url(#grad-${title.replace(/\s+/g, '')})`} />
          )}
          <path
            d={pathD}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((p, i) => {
            const cx = getX(i);
            const cy = getY(p.value);
            const isAbnormal = p.status && p.status !== 'within_expected';
            const isHovered = hoveredIdx === i;
            return (
              <g
                key={i}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <line
                    x1={cx}
                    y1={padT}
                    x2={cx}
                    y2={padT + plotH}
                    stroke="rgba(110, 231, 183, 0.35)"
                    strokeDasharray="3 3"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : 3.5}
                  fill={isAbnormal ? '#f59e0b' : accentColor}
                  stroke="#030706"
                  strokeWidth="1.5"
                />
                {(i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)) && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    fill="rgba(167, 243, 208, 0.55)"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {p.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
