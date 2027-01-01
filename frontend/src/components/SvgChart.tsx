import React from 'react';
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

      {series.map((vals, n) => {
        const color = colors[n] || colors[0];
        let pathD = '';
        vals.forEach((v, i) => {
          if (v == null) return;
          const x = X(i);
          const y = Y(v);
          pathD += `${i > 0 && vals[i - 1] != null ? ' L' : ' M'}${x} ${y}`;
        });
        return (
          <g key={n}>
            <path
              d={pathD}
              fill="none"
              stroke={color}
              strokeWidth={mini ? 2 : 3}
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
                    r={mini ? 2.6 : 5}
                    fill={color}
                    stroke="white"
                    strokeWidth={1.5}
                  >
                    <title>{`${frameLabel(frames[i].day, frames[i].sampleTime)} · ${v}`}</title>
                  </circle>
                  {!mini && (
                    <text
                      x={x}
                      y={y + (n ? 18 : -10)}
                      textAnchor="middle"
                      fill={color}
                      fontWeight="bold"
                      fontSize="13"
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
