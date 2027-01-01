import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { SvgChart } from '../../components/SvgChart';
import { useApp } from '../../context/AppContext';
import {
  formatDate,
  frameLabel,
  REFS,
  TESTS,
  UNITS,
  VIT_COLORS,
  VIT_NAMES,
  VIT_UNITS,
  vitalValue,
} from '../../lib/constants';
import { PatientBanner } from './PatientBanner';

export const PatientOverviewPage: React.FC = () => {
  const { patientState, patientLoading } = useApp();
  const [vitalModalIdx, setVitalModalIdx] = useState<number | null>(null);
  const navigate = useNavigate();

  if (patientLoading && !patientState) {
    return <div className="card pad">Đang tải hồ sơ bệnh nhân...</div>;
  }
  if (!patientState) return null;

  const { patient, effective, visibleFrames } = patientState;
  const latestFrame = visibleFrames[visibleFrames.length - 1];

  return (
    <>
      <PatientBanner title="Bệnh án bệnh nhân" />

      <div className="stats">
        {VIT_NAMES.map((name, idx) => (
          <button
            key={name}
            type="button"
            className="card stat vit4"
            onClick={() => setVitalModalIdx(idx)}
          >
            <span style={{ color: VIT_COLORS[idx] }}>
              <Icon id={13 + idx} size={17} /> {name}
            </span>
            <div>
              <strong>{vitalValue(latestFrame.vital, idx)}</strong>{' '}
              <small>{VIT_UNITS[idx]}</small>
            </div>
            <SvgChart
              frames={visibleFrames}
              series={
                idx === 0
                  ? [
                      visibleFrames.map((r) => r.vital[0]),
                      visibleFrames.map((r) => r.vital[1]),
                    ]
                  : [visibleFrames.map((r) => r.vital[idx + 1])]
              }
              colors={idx === 0 ? [VIT_COLORS[0], '#4488cc'] : [VIT_COLORS[idx]]}
              mini
            />
            <small>{frameLabel(latestFrame.day, latestFrame.sampleTime)} ↗</small>
          </button>
        ))}
      </div>

      <div className="grid">
        <section className="card">
          <div className="between pad">
            <h3>
              <Icon id={3} />
              {effective.dischargeDate
                ? 'Thuốc khi ra viện'
                : effective.isPractice
                ? 'Đơn thực hành'
                : 'Thuốc đang dùng'}{' '}
              <span className="pill">{effective.meds.length}</span>
            </h3>
            <button type="button" className="link" onClick={() => navigate('/treatment')}>
              Xem tất cả <Icon id={17} size={14} />
            </button>
          </div>
          <DataTable
            caption="Danh sách thuốc hiện tại"
            headers={['Hoạt chất', 'Liều mỗi lần', 'Đường dùng', 'Cách dùng']}
          >
            {effective.meds.map((m, i) => (
              <tr key={i}>
                <td>
                  <b>{m[0]}</b>
                </td>
                <td>{m[1]}</td>
                <td>{m[2]}</td>
                <td>{m[3]}</td>
              </tr>
            ))}
            {!effective.meds.length && (
              <tr>
                <td colSpan={4} className="muted">
                  Chưa có thuốc trong đơn tại mốc này.
                </td>
              </tr>
            )}
          </DataTable>
        </section>

        <section className="card">
          <div className="between pad">
            <h3>
              <Icon id={4} />
              LIS · {formatDate(latestFrame.day).slice(0, 5)} · {latestFrame.reportedTime}
            </h3>
            <button type="button" className="link" onClick={() => navigate('/lis')}>
              Xem LIS <Icon id={17} size={14} />
            </button>
          </div>
          <DataTable caption="Tóm tắt xét nghiệm" headers={['Chỉ số', 'Kết quả', 'Đơn vị']}>
            {[0, 1, 2, 6].map((idx) => {
              const val = effective.computedLabs[idx];
              const ref = idx === 0 ? REFS[0] : null;
              const up = ref && val != null && val > ref[1];
              const down = ref && val != null && val < ref[0];
              return (
                <tr key={idx}>
                  <td>{TESTS[idx]}</td>
                  <td>
                    {up || down ? (
                      <span className={`pill ${up ? 's2' : 's1'}`}>
                        {val} {up ? '↑' : '↓'}
                      </span>
                    ) : (
                      <b>{val ?? '—'}</b>
                    )}
                  </td>
                  <td>{UNITS[idx]}</td>
                </tr>
              );
            })}
          </DataTable>
        </section>
      </div>

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={2} />
            Diễn biến gần nhất
          </h3>
          <button type="button" className="link" onClick={() => navigate('/profile')}>
            Xem toàn bộ <Icon id={17} size={14} />
          </button>
        </div>
        <div className="pad" style={{ paddingTop: 0 }}>
          {latestFrame.evalText}
        </div>
      </section>

      <div className="note between wrap">
        <div className="row">
          <Icon id={7} />
          <span>
            <b>Bài tập ca {patient.caseIndex + 1}</b> · {patient.code}
          </span>
        </div>
        <button type="button" className="primary compact" onClick={() => navigate('/exercises')}>
          Vào giải bài tập <Icon id={17} size={14} />
        </button>
      </div>

      <ModalDialog
        open={vitalModalIdx != null}
        title={
          vitalModalIdx != null
            ? `${VIT_NAMES[vitalModalIdx]} · ${VIT_UNITS[vitalModalIdx]}`
            : ''
        }
        onClose={() => setVitalModalIdx(null)}
      >
        {vitalModalIdx != null && (
          <>
            <div className="row wrap">
              {VIT_NAMES.map((n, k) => (
                <button
                  key={n}
                  type="button"
                  className={`compact ${k === vitalModalIdx ? 'primary' : ''}`}
                  onClick={() => setVitalModalIdx(k)}
                >
                  {n}
                </button>
              ))}
            </div>
            <b>
              {patient.name} · {patient.code}
            </b>
            {vitalModalIdx === 0 && (
              <div className="row">
                <span className="pill">Tâm thu</span>
                <span className="pill s0">Tâm trương</span>
              </div>
            )}
            <SvgChart
              frames={visibleFrames}
              series={
                vitalModalIdx === 0
                  ? [
                      visibleFrames.map((r) => r.vital[0]),
                      visibleFrames.map((r) => r.vital[1]),
                    ]
                  : [visibleFrames.map((r) => r.vital[vitalModalIdx + 1])]
              }
              colors={
                vitalModalIdx === 0
                  ? [VIT_COLORS[0], '#4488cc']
                  : [VIT_COLORS[vitalModalIdx]]
              }
            />
            <DataTable
              caption="Bảng sinh hiệu theo mốc"
              headers={['Ngày và giờ', 'HA (mmHg)', 'Mạch / phút', 'SpO₂ (%)', '°C']}
            >
              {visibleFrames.map((r) => (
                <tr key={r.frameIndex}>
                  <td>
                    {formatDate(r.day)} · {r.sampleTime}
                  </td>
                  {VIT_NAMES.map((_, k) => (
                    <td key={k}>
                      {k === vitalModalIdx ? (
                        <b className="green">{vitalValue(r.vital, k)}</b>
                      ) : (
                        vitalValue(r.vital, k)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </DataTable>
          </>
        )}
      </ModalDialog>
    </>
  );
};
