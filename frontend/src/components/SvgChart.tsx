import React, { useId } from 'react';
import { frameLabel } from '../lib/constants';
import { ClinicalFrame } from '../types';

interface SvgChartProps {
  frames: ClinicalFrame[];
  series: Array<Array<number | null>>;
  colors: string[];
  mini?: boolean;
}

export const SvgChart: React.FC<SvgChartProps> = ({
  frames,
  series,
  colors,
  mini = false,
}) => {
  const gradPrefix = useId().replace(/:/g, '');
  const all = series.flat().filter((v): v is number => v != null && !Number.isNaN(v));
  if (!all.length) {
    return <small>Chưa có kết quả tại các mốc đã chọn.</small>;
  }

  const W = mini ? 112 : 640;
  const H = mini ? 42 : 215;
  const L = mini ? 4 : 62;
  const R = mini ? 4 : 54;
  const T = mini ? 5 : 26;
  const B = mini ? 5 : 45;

  let min = Math.min(...all);
  let max = Math.max(...all);
  const margin = Math.max((max - min) * 0.15, Math.abs(max) * 0.005, 0.05);
  min -= margin;
  max += margin;

  const lastHours = frames[frames.length - 1]?.hoursOffset || 1;
  const X = (i: number) =>
    frames.length === 1 ? W / 2 : L + ((W - L - R) * frames[i].hoursOffset) / lastHours;
  const Y = (val: number) => T + ((max - val) * (H - T - B)) / (max - min);

  return (
    <svg
      className={mini ? 'tiny4' : 'plot4'}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Diễn biến theo thời gian"
    >
      {!mini &&
        [0, 1, 2, 3].map((i) => {
          const val = min + ((max - min) * i) / 3;
          return (
            <g key={i}>
              <path
                d={`M${L} ${Y(val)}H${W - R}`}
                stroke="#dfeae6"
                strokeDasharray="4 4"
              />
              <text
                x={L - 10}
                y={Y(val) + 4}
                textAnchor="end"
                fill="#60777b"
                fontSize="11"
              >
                {Number(val.toFixed(2))}
              </text>
            </g>
          );
        })}

      {!mini &&
        frames.map((r, i) => {
          const x = X(i);
          const crowded = i > 0 && x - X(i - 1) < 82;
          return (
            <text
              key={i}
              fill="#506a70"
              fontSize="11"
              textAnchor="middle"
              x={x}
              y={H - (crowded ? 5 : 22)}
            >
              {frameLabel(r.day, r.sampleTime)}
            </text>
          );
        })}

      <defs>
        {series.map((_, n) => {
          const color = colors[n] || colors[0];
          return (
            <linearGradient key={n} id={`${gradPrefix}-area-${n}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={mini ? 0.22 : 0.14} />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          );
        })}
      </defs>

      {series.map((vals, n) => {
        const color = colors[n] || colors[0];
        let pathD = '';
        const baselineY = H - B;
        const areaSegments: string[] = [];
        let segPoints: Array<{ x: number; y: number }> = [];

        const flushSegment = () => {
          if (segPoints.length >= 2) {
            const first = segPoints[0];
            const last = segPoints[segPoints.length - 1];
            const line = segPoints
              .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`)
              .join(' ');
            areaSegments.push(`${line} L${last.x} ${baselineY} L${first.x} ${baselineY} Z`);
          }
          segPoints = [];
        };

        vals.forEach((v, i) => {
          if (v == null) {
            flushSegment();
            return;
          }
          const x = X(i);
          const y = Y(v);
          pathD += `${i > 0 && vals[i - 1] != null ? ' L' : ' M'}${x} ${y}`;
          segPoints.push({ x, y });
        });
        flushSegment();

        return (
          <g key={n}>
            {n === 0 &&
              areaSegments.map((segD, sIdx) => (
                <path key={sIdx} d={segD} fill={`url(#${gradPrefix}-area-0)`} />
              ))}
            <path
              d={pathD}
              fill="none"
              stroke={color}
              strokeWidth={mini ? 2.2 : 3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {vals.map((v, i) => {
              if (v == null) return null;
              const x = X(i);
              const y = Y(v);
              return (
                <g key={i}>
                  <circle
                    cx={x}
                    cy={y}
                    r={mini ? 2.7 : 5}
                    fill={color}
                    stroke="white"
                    strokeWidth={mini ? 1.5 : 2}
                  >
                    <title>{`${frameLabel(frames[i].day, frames[i].sampleTime)} · ${v}`}</title>
                  </circle>
                  {!mini && (
                    <text
                      x={x}
                      y={y + (n ? 18 : -11)}
                      textAnchor="middle"
                      fill={color}
                      fontWeight="700"
                      fontSize="12.5"
                    >
                      {v}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
};
