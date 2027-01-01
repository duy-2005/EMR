import React, { useState } from 'react';
import { Icon } from '../../components/Icons';
import { useApp } from '../../context/AppContext';
import { formatDate } from '../../lib/constants';
import { PatientBanner } from './PatientBanner';

export const PacsPage: React.FC = () => {
  const { patientState } = useApp();
  const [zoom, setZoom] = useState(1);
  const [brightness, setBrightness] = useState(1);

  if (!patientState) return null;
  const { patient } = patientState;

  return (
    <>
      <PatientBanner title="Hình ảnh - PACS" />

      {!patient.hasPacs ? (
        <section className="card">
          <div className="pad">
            <h3>
              <Icon id={5} /> PACS · {patient.code}
            </h3>
            <p className="muted" style={{ marginTop: 10 }}>
              Chưa có phim đính kèm trong đợt này. Xem kết quả thăm khám và thủ thuật trong
              phần diễn biến.
            </p>
          </div>
        </section>
      ) : (
        <section className="card">
          <div className="between pad">
            <h3>
              <Icon id={5} /> PACS · X-quang ngực thẳng
            </h3>
            <span className="pill s0">Sơ đồ minh họa</span>
          </div>
          <div className="tw pad" style={{ paddingTop: 0 }}>
            <div style={{ background: '#10212b', borderRadius: 10, overflow: 'hidden' }}>
              <svg
                viewBox="0 0 360 370"
                style={{
                  width: '100%',
                  display: 'block',
                  transformOrigin: 'center',
                  transform: `scale(${zoom})`,
                  filter: `brightness(${brightness})`,
                }}
                role="img"
                aria-label="Sơ đồ X-quang ngực minh họa"
              >
                <text x="18" y="28" fill="white" fontSize="16">
                  R
                </text>
                <path
                  fill="#58717b"
                  d="M135 8H225Q220 45 298 56Q354 67 330 190V360H30V170Q8 70 62 56Q140 45 135 8"
                />
                <path
                  stroke="#aac3c9"
                  strokeWidth="29"
                  strokeDasharray="10 2"
                  d="M180 10V365"
                />
                {[0, 1].map((side) => (
                  <g
                    key={side}
                    transform={side ? 'translate(360 0) scale(-1 1)' : undefined}
                  >
                    <path
                      fill="#1e3542"
                      d="M155 115Q135 20 80 97Q37 158 49 305Q100 265 158 307Z"
                    />
                    {Array.from({ length: 10 }, (_, j) => (
                      <path
                        key={j}
                        d={`M170 ${68 + j * 20} Q20 ${73 + j * 20} 62 ${120 + j * 20}`}
                        fill="none"
                        stroke="#d5e7eb"
                        opacity=".36"
                        strokeWidth="8"
                      />
                    ))}
                  </g>
                ))}
                <path
                  fill="#90a5ab"
                  d="M145 270 Q132 160 202 193T264 277Q196 306 145 270"
                />
                {patient.caseIndex === 7 && (
                  <ellipse cx="265" cy="246" rx="42" ry="24" fill="#ffffff77" />
                )}
                {patient.caseIndex === 3 && (
                  <ellipse cx="92" cy="246" rx="42" ry="24" fill="#ffffff77" />
                )}
              </svg>
            </div>

            <div className="stack" style={{ alignContent: 'start' }}>
              <h2>Phiếu kết quả {patient.code}</h2>
              <p className="muted">
                {patient.name} · {formatDate(patient.admitDate)} · 06:55
              </p>
              <p>{patient.pacsFinding}</p>

              <label>
                Phóng đại ({zoom.toFixed(1)}×)
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
              </label>

              <label>
                Độ sáng ({brightness.toFixed(1)})
                <input
                  type="range"
                  min={0.4}
                  max={2}
                  step={0.1}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                />
              </label>

              <small>
                Hình vẽ phục vụ thao tác xem phiếu, không dùng để đọc phim. Không kết nối DICOM.
              </small>
            </div>
          </div>
        </section>
      )}
    </>
  );
};
