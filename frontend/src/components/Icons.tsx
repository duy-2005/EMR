import React from 'react';

const PATHS = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', // 0 dashboard
  'M15 21v-2a6 5 0 0 0-12 0v2 M9 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M16 4q6 3 0 7 M17 15q5 1 4 6', // 1 users
  'M9 3h6v4H9z M8 5H5v16h14V5h-3 M9 12h6m-6 4h4', // 2 clipboard
  'M4 12 12 4a5.65 5.65 0 0 1 8 8l-8 8a5.65 5.65 0 0 1-8-8 M8 8l8 8', // 3 pill
  'M8 3h8 M10 3v7L3 20q0 1 2 1h14q2 0 2-1L14 10V3 M7 15h10', // 4 flask
  'M3 3h18v18H3z M3 17l6-6 5 5 3-3 4 4 M16 8a1 1 0 1 0 .01 0', // 5 image
  'M12 22S3 17 3 10V5l9-3 9 3v5q0 7-9 12 M8 12l3 3 5-6', // 6 shield
  'M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15', // 7 book
  'M4 20V10m8 10V4m8 16v-7', // 8 chart
  'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3h.01', // 9 help
  'M5 12h14M12 5v14', // 10 plus
  'M7 10l5 5 5-5', // 11 chevron down
  'M3 6h18M3 12h18M3 18h18', // 12 menu
  'M2 12h5l3-8 4 16 3-8h5', // 13 pulse
  'M12 21 4 13C-2 5 7 0 12 7c5-7 14-2 8 6z', // 14 heart
  'M12 2S4 11 5 15a7 7 0 0 0 14 0Q19 11 12 2z', // 15 drop
  'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0 M12 10v7', // 16 thermo
  'M4 12h16m-6-6 6 6-6 6', // 17 arrow right
  'M12 3 2 21h20z M12 10v4m0 3h.01', // 18 warn
  'M5 5l14 14M5 19 19 5', // 19 close
  'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9', // 20 logout
  'M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11', // 21 check square
];

export const Icon: React.FC<{ id: number; size?: number }> = ({ id, size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinejoin="round"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d={PATHS[id] || PATHS[0]} />
  </svg>
);
