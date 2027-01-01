import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { SvgChart } from '../../components/SvgChart';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import {
  computeFrameLabs,
  formatDate,
  frameLabel,
  NO_LAB_FOCUS,
  REFS,
  TESTS,
  UNITS,
} from '../../lib/constants';
import { EffectivePatientState } from '../../types';
import { PatientBanner } from './PatientBanner';

export const LisPage: React.FC = () => {
  const { patientState, setPatientStateDirect, toast } = useApp();
  const navigate = useNavigate();
  const [focusIdx, setFocusIdx] = useState<number>(8);
  const [momentIdx, setMomentIdx] = useState<number>(3);
  const [editOpen, setEditOpen] = useState(false);
  const [labInputs, setLabInputs] = useState<string[]>(['', '', '', '', '', '']);

  if (!patientState) return null;
  const { patient, effective, visibleFrames } = patientState;

  const names = [...TESTS, patient.focusMetric];
  const units = [...UNITS, patient.focusUnit];
  const allRows = visibleFrames.map((f) => [
    ...computeFrameLabs({
      age: effective.age,
      weight: f.frameIndex === 22 || patient.caseIndex === 22 ? (f.focusValue ?? effective.weight) : effective.weight,
      height: effective.height,
      sex: effective.sex,
      pregnancyWeek: effective.pregnancyWeek,
      labs: f.labs,
    }),
    f.focusValue,
  ]);

  const validIndices = names
    .map((_, i) => i)
    .filter(
      (i) =>
        allRows.some((r) => r[i] != null) &&
        !(i === 8 && NO_LAB_FOCUS.includes(patient.focusMetric))
    );

  const activeFocus = validIndices.includes(focusIdx)
    ? focusIdx
    : validIndices.includes(8)
    ? 8
    : validIndices[0] ?? 0;

  const safeMoment = Math.min(momentIdx, visibleFrames.length - 1);
  const seriesValues = allRows.map((row) => row[activeFocus]);
  const nonNull = seriesValues.filter((v): v is number => v != null);
  const firstVal = nonNull[0];
  const lastVal = nonNull[nonNull.length - 1];
  const delta = firstVal != null && lastVal != null ? Number((lastVal - firstVal).toFixed(2)) : 0;
  const currentFrame = visibleFrames[safeMoment];
  const currentRow = allRows[safeMoment];

  const refRangeText = (i: number) =>
    i === 0 ? '3,5 – 5,1' : i === 3 ? '135 – 145' : i === 4 ? '1,12 – 1,32' : i === 6 ? 'Ước tính' : 'Đối chiếu bệnh cảnh';

  const renderCell = (val: number | null, idx: number, selected: boolean) => {
    const ref = [0, 3, 4].includes(idx) ? REFS[idx] : null;
    if (val == null) return '—';
    if (ref && val > ref[1]) return <span className="pill s2">{val} ↑</span>;
    if (ref && val < ref[0]) return <span className="pill s1">{val} ↓</span>;
    if (selected) return <span className="pill s0">{val}</span>;
    return <b>{val}</b>;
  };

  const openEdit = () => {
    setLabInputs(effective.labs.slice(0, 6).map((x) => (x == null ? '' : String(x))));
    setEditOpen(true);
  };

  const saveLabs = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const labs = labInputs.map((v) => (v.trim() === '' ? null : Number(v)));
      const updated = await apiRequest<EffectivePatientState>(
        `/api/practice/${patient.code}/labs`,
        {
          method: 'PATCH',
          body: JSON.stringify({ labs }),
        }
      );
      setPatientStateDirect(updated);
      setEditOpen(false);
      toast('Đã lưu kết quả LIS mốc cuối và tính lại eGFR / CrCl.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể lưu xét nghiệm.', 's2');
    }
  };

  return (
    <>
      <PatientBanner title="Xét nghiệm · LIS" />

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={4} /> Diễn biến xét nghiệm
          </h3>
          <span className="pill">{visibleFrames.length} lần lấy mẫu</span>
        </div>

        <div className="pad stack" style={{ paddingTop: 0 }}>
          <div className="row wrap">
            {validIndices.map((idx) => (
              <button
                key={idx}
                type="button"
                className={`compact ${idx === activeFocus ? 'primary' : ''}`}
                onClick={() => setFocusIdx(idx)}
              >
                {names[idx]}
              </button>
            ))}
          </div>

          <div className="between wrap">
            <h2>
              {names[activeFocus]} <small style={{ display: 'inline' }}>{units[activeFocus]}</small>
            </h2>
            <div className="row wrap">
              <span className="pill s0">Đầu {firstVal ?? '—'}</span>
              <span className="pill">Cuối {lastVal ?? '—'}</span>
              <span className="pill s0">
                Thay đổi {delta > 0 ? `+${delta}` : delta}
              </span>
            </div>
          </div>

          <SvgChart frames={visibleFrames} series={[seriesValues]} colors={['#087452']} />
          <small>
            Trục thời gian theo lúc lấy mẫu. Khoảng trống là dữ liệu thiếu.
          </small>
        </div>

        <DataTable
          caption="Bảng so sánh xét nghiệm theo mốc"
          headers={[
            'Chỉ số',
            ...visibleFrames.map((f, k) => (
              <button
                key={k}
                type="button"
                className={`compact ${k === safeMoment ? 'primary' : ''}`}
                onClick={() => setMomentIdx(k)}
              >
                {frameLabel(f.day, f.sampleTime)}
              </button>
            )),
          ]}
        >
          {validIndices.map((i) => (
            <tr key={i}>
              <td>
                <button type="button" className="link" onClick={() => setFocusIdx(i)}>
                  {names[i]}
                </button>
                <small>{units[i]}</small>
              </td>
              {allRows.map((row, k) => (
                <td key={k}>{renderCell(row[i], i, k === safeMoment)}</td>
              ))}
            </tr>
          ))}
        </DataTable>
      </section>

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={4} /> Phiếu LIS · {formatDate(currentFrame.day)}
          </h3>
          {!effective.dischargeDate && safeMoment === visibleFrames.length - 1 && (
            <button type="button" className="compact" onClick={openEdit}>
              Sửa mốc cuối
            </button>
          )}
        </div>
        <div className="between pad" style={{ paddingTop: 0 }}>
          <small>
            Lấy mẫu {currentFrame.sampleTime} · Trả kết quả {currentFrame.reportedTime} ·{' '}
            {patient.code}
          </small>
          <button type="button" className="link" onClick={() => navigate('/profile')}>
            Diễn biến và y lệnh ↗
          </button>
        </div>
        <DataTable
          caption="Phiếu kết quả xét nghiệm"
          headers={['Xét nghiệm', 'Kết quả', 'Đơn vị', 'Tham chiếu mô phỏng']}
        >
          {validIndices.map((i) => (
            <tr key={i}>
              <td>{names[i]}</td>
              <td>{renderCell(currentRow[i], i, false)}</td>
              <td>{units[i]}</td>
              <td>{refRangeText(i)}</td>
            </tr>
          ))}
        </DataTable>
      </section>

      {NO_LAB_FOCUS.includes(patient.focusMetric) && (
        <section className="card pad stack">
          <h3>
            <Icon id={13} /> {patient.focusMetric} · {patient.focusUnit}
          </h3>
          <SvgChart
            frames={visibleFrames}
            series={[visibleFrames.map((f) => f.focusValue)]}
            colors={['#2364a8']}
          />
        </section>
      )}

      <div className="note">
        eGFR người lớn theo CKD-EPI 2021, trẻ em theo Schwartz 2009. CrCl người lớn theo
        Cockcroft–Gault với cân nặng hồ sơ. Không tính trong thai kỳ. CDSS và bộ lọc sử dụng
        mốc cuối trong hồ sơ đang mở.{' '}
        <a
          href="https://www.niddk.nih.gov/research-funding/research-programs/kidney-disease/laboratory-evaluation/glomerular-filtration-rate-equations/adults"
          target="_blank"
          rel="noopener noreferrer"
        >
          NIDDK ↗
        </a>
      </div>

      <ModalDialog
        open={editOpen}
        title="Nhập kết quả xét nghiệm mô phỏng"
        onClose={() => setEditOpen(false)}
      >
        <form className="stack" onSubmit={saveLabs}>
          <div className="tw">
            {TESTS.slice(0, 6).map((t, i) => (
              <label key={t}>
                {t} ({UNITS[i]})
                <input
                  type="number"
                  step="any"
                  min={i === 1 ? 0.01 : 0}
                  placeholder="Chưa có kết quả"
                  value={labInputs[i]}
                  onChange={(e) => {
                    const next = [...labInputs];
                    next[i] = e.target.value;
                    setLabInputs(next);
                  }}
                />
              </label>
            ))}
          </div>
          <button type="submit" className="primary">
            Lưu và tính lại
          </button>
        </form>
      </ModalDialog>
    </>
  );
};
