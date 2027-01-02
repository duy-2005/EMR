import React, { useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { LEVELS, MODES } from '../../lib/constants';
import { CdssEvaluationResult, EffectivePatientState } from '../../types';
import { PatientBanner } from '../emr/PatientBanner';

export const TreatmentPage: React.FC = () => {
  const { patientState, setPatientStateDirect, openOrderModal, toast } = useApp();
  const [reviewResult, setReviewResult] = useState<CdssEvaluationResult | null>(null);
  const [noteA, setNoteA] = useState('');
  const [noteB, setNoteB] = useState('');
  const [resetting, setResetting] = useState(false);

  if (!patientState) return null;
  const { patient, effective } = patientState;

  const resetCase = async () => {
    if (
      !window.confirm(
        'Khôi phục đơn điều trị và hồ sơ ca này về trạng thái ban đầu? (Bài làm ở mục Bài tập và lịch sử cảnh báo CDSS vẫn được giữ.)'
      )
    ) {
      return;
    }
    setResetting(true);
    try {
      const updated = await apiRequest<EffectivePatientState>(`/api/practice/${patient.code}`, {
        method: 'DELETE',
      });
      setPatientStateDirect(updated);
      toast('Đã khôi phục ca bệnh về đơn điều trị ban đầu.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể khôi phục ca ban đầu.', 's2');
    } finally {
      setResetting(false);
    }
  };

  const stopMed = async (index: number, name: string) => {
    if (!window.confirm(`Ngừng ${name} trong hồ sơ này?`)) return;
    try {
      const updated = await apiRequest<EffectivePatientState>(
        `/api/practice/${patient.code}/meds/${index}`,
        { method: 'DELETE' }
      );
      setPatientStateDirect(updated);
      toast(`Đã ngừng ${name}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể ngừng thuốc.', 's2');
    }
  };

  const scanWholeOrder = async () => {
    try {
      const res = await apiRequest<CdssEvaluationResult>('/api/cdss/evaluate', {
        method: 'POST',
        body: JSON.stringify({ patientCode: patient.code }),
      });
      await apiRequest('/api/cdss/commit', {
        method: 'POST',
        body: JSON.stringify({ patientCode: patient.code, decision: 'accept', reason: '' }),
      });
      if (!res.hits.length) {
        toast('Không gặp quy tắc CDSS đang bật. Không đồng nghĩa với an toàn tuyệt đối.', 's0');
        return;
      }
      setReviewResult(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Lỗi rà soát toàn đơn.', 's2');
    }
  };

  const saveNote = async () => {
    if (!noteA.trim() && !noteB.trim()) return;
    try {
      const updated = await apiRequest<EffectivePatientState>(
        `/api/practice/${patient.code}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({ a: noteA, b: noteB }),
        }
      );
      setPatientStateDirect(updated);
      setNoteA('');
      setNoteB('');
      toast('Đã lưu ghi chép.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể lưu ghi chép.', 's2');
    }
  };

  return (
    <>
      <PatientBanner title="Kê đơn & điều trị" />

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
          {!effective.dischargeDate && (
            <div className="row wrap" style={{ gap: 8 }}>
              {!patient.dischargeDate && (
                <button
                  type="button"
                  className="compact"
                  disabled={resetting}
                  onClick={resetCase}
                >
                  {resetting ? 'Đang khôi phục...' : 'Khôi phục ca ban đầu'}
                </button>
              )}
              <button type="button" className="compact primary" onClick={() => openOrderModal()}>
                <Icon id={10} size={15} /> Thêm thuốc
              </button>
            </div>
          )}
        </div>
        <DataTable
          caption="Đơn thuốc hiện tại"
          headers={['Hoạt chất', 'Liều mỗi lần', 'Đường dùng', 'Cách dùng', 'Thao tác']}
        >
          {effective.meds.map((m, i) => (
            <tr key={i}>
              <td>
                <b>{m[0]}</b>
                <small>{m[4] || 'Hồ sơ mô phỏng'}</small>
              </td>
              <td>{m[1]}</td>
              <td>{m[2]}</td>
              <td>{m[3]}</td>
              <td>
                {effective.dischargeDate ? (
                  '—'
                ) : (
                  <div className="row wrap" style={{ gap: 4 }}>
                    <button
                      type="button"
                      className="link"
                      onClick={() => openOrderModal({ editIndex: i, initialMed: m })}
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      className="link danger"
                      onClick={() => stopMed(i, m[0])}
                    >
                      Ngừng
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
          {!effective.meds.length && (
            <tr>
              <td colSpan={5} className="muted">
                Chưa có thuốc trong đơn tại mốc này.
              </td>
            </tr>
          )}
        </DataTable>
      </section>

      {!effective.dischargeDate && (
        <div className="note between wrap">
          <div className="row">
            <Icon id={6} />
            <span>Kiểm tra lại CDSS sau khi thay đổi hồ sơ, xét nghiệm hoặc đơn thuốc.</span>
          </div>
          <button type="button" onClick={scanWholeOrder}>
            Kiểm tra toàn bộ đơn
          </button>
        </div>
      )}

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={2} /> Ghi chép thực hành
          </h3>
          <span className="pill s0">Lưu theo tài khoản</span>
        </div>
        <div className="pad stack" style={{ paddingTop: 0 }}>
          {!effective.dischargeDate ? (
            <>
              <div className="tw">
                <label>
                  Diễn biến
                  <input
                    placeholder="Nhận xét của sinh viên"
                    value={noteA}
                    onChange={(e) => setNoteA(e.target.value)}
                  />
                </label>
                <label>
                  Y lệnh
                  <input
                    placeholder="Chỉ định hoặc kế hoạch theo dõi"
                    value={noteB}
                    onChange={(e) => setNoteB(e.target.value)}
                  />
                </label>
              </div>
              <div>
                <button type="button" className="primary" onClick={saveNote}>
                  Lưu ghi chép
                </button>
              </div>
            </>
          ) : (
            <p className="muted">Hồ sơ đã ra viện. Mở bản thực hành theo mốc để ghi chép.</p>
          )}

          {effective.notes.map((n, idx) => (
            <div key={idx} className="split">
              <small>{n.t}</small>
              <div className="tw" style={{ marginTop: 4 }}>
                <div>{n.a || '—'}</div>
                <div>{n.b || '—'}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <ModalDialog
        open={reviewResult != null}
        title={
          reviewResult ? `Kết quả rà soát CDSS · ${reviewResult.hits.length} cảnh báo` : ''
        }
        onClose={() => setReviewResult(null)}
      >
        {reviewResult && (
          <div className="stack">
            <small>{reviewResult.contextSnapshot}</small>
            <div>
              {reviewResult.hits.map((hit, idx) => (
                <div key={idx} className={`alert s${hit.rule.level}`}>
                  <b>
                    {MODES[hit.rule.mode]} · Mức {LEVELS[hit.rule.level].toLowerCase()} ·{' '}
                    {hit.rule.drug}
                  </b>
                  <p>{hit.rule.note}</p>
                  <small>{hit.description}</small>
                </div>
              ))}
            </div>
            <button type="button" className="primary" onClick={() => setReviewResult(null)}>
              Đóng
            </button>
          </div>
        )}
      </ModalDialog>
    </>
  );
};
