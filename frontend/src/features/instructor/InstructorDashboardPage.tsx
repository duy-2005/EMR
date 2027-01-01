import React, { useCallback, useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { apiRequest, downloadCsv } from '../../lib/api';
import { MODES } from '../../lib/constants';
import { ExerciseSubmission } from '../../types';

interface StatsData {
  studentCount: number;
  exerciseCount: number;
  submittedCount: number;
  gradedCount: number;
  averageScore: number | null;
  cdssAlertCount: number;
}

export const InstructorDashboardPage: React.FC = () => {
  const { toast } = useApp();
  const [stats, setStats] = useState<StatsData | null>(null);
  const [submissions, setSubmissions] = useState<ExerciseSubmission[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [className, setClassName] = useState('');
  const [status, setStatus] = useState('');

  const [gradingItem, setGradingItem] = useState<ExerciseSubmission | null>(null);
  const [score, setScore] = useState('8');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (className) qs.set('className', className);
      if (status) qs.set('status', status);

      const [statsRes, subRes] = await Promise.all([
        apiRequest<StatsData>('/api/instructor/stats'),
        apiRequest<{ items: ExerciseSubmission[]; classes: string[] }>(
          `/api/instructor/submissions${qs.toString() ? `?${qs}` : ''}`
        ),
      ]);
      setStats(statsRes);
      setSubmissions(subRes.items);
      setClasses(subRes.classes);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không tải được dữ liệu giảng viên.', 's2');
    }
  }, [q, className, status, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openGrade = (sub: ExerciseSubmission) => {
    setGradingItem(sub);
    setScore(sub.score != null ? String(sub.score) : '8');
    setFeedback(sub.lecturerFeedback || '');
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingItem) return;
    setBusy(true);
    try {
      await apiRequest(`/api/instructor/submissions/${gradingItem.id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({
          score: Number(score),
          lecturerFeedback: feedback,
        }),
      });
      toast('Đã lưu điểm và nhận xét cho sinh viên.');
      setGradingItem(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể chấm điểm.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (className) qs.set('className', className);
      if (status) qs.set('status', status);
      await downloadCsv(
        `/api/instructor/submissions/export.csv${qs.toString() ? `?${qs}` : ''}`,
        'HUP_BangDiem.csv'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không xuất được CSV.', 's2');
    }
  };

  const handleDeleteOne = async (sub: ExerciseSubmission) => {
    if (!window.confirm(`Xóa bài nộp của ${sub.studentName} (${sub.patientCode})?`)) return;
    try {
      await apiRequest(`/api/instructor/submissions/${sub.id}`, { method: 'DELETE' });
      toast('Đã xóa bài nộp.');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể xóa bài nộp.', 's2');
    }
  };

  const handleBulkDelete = async (scope: 'graded' | 'draft' | 'all') => {
    const scopeLabel =
      scope === 'graded'
        ? 'tất cả bài ĐÃ CHẤM'
        : scope === 'draft'
        ? 'tất cả bản NHÁP chưa nộp'
        : 'TOÀN BỘ bài nộp';
    const clsNote = className ? ` của lớp "${className}"` : '';
    if (
      !window.confirm(
        `Xác nhận xóa ${scopeLabel}${clsNote}? Nên bấm "Xuất CSV bảng điểm" trước khi xóa để lưu trữ.`
      )
    ) {
      return;
    }
    try {
      const qs = new URLSearchParams({ scope });
      if (className) qs.set('className', className);
      const res = await apiRequest<{ deletedCount: number }>(
        `/api/instructor/submissions?${qs}`,
        { method: 'DELETE' }
      );
      toast(`Đã dọn ${res.deletedCount} bài nộp.`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể xóa dữ liệu.', 's2');
    }
  };

  return (
    <>
      <div className="between wrap">
        <h1>Chấm bài &amp; Thống kê lớp học</h1>
        <div className="row wrap">
          <button type="button" className="compact primary" onClick={handleExportCsv}>
            <Icon id={8} size={15} /> Xuất CSV bảng điểm
          </button>
          <button
            type="button"
            className="compact danger-btn"
            onClick={() => handleBulkDelete('graded')}
          >
            Dọn bài đã chấm
          </button>
          <button
            type="button"
            className="compact danger-btn"
            onClick={() => handleBulkDelete('all')}
          >
            Xóa toàn bộ bài nộp
          </button>
        </div>
      </div>

      {stats && (
        <div className="stats">
          <div className="card stat">
            <small>Sinh viên đã đăng ký</small>
            <div>
              <strong>{stats.studentCount}</strong>
            </div>
          </div>
          <div className="card stat">
            <small>Bài đã nộp / Đã chấm</small>
            <div>
              <strong className="green">
                {stats.submittedCount} / {stats.gradedCount}
              </strong>
            </div>
          </div>
          <div className="card stat">
            <small>Điểm trung bình</small>
            <div>
              <strong>{stats.averageScore ?? '—'}</strong> <small>/ 10</small>
            </div>
          </div>
          <div className="card stat">
            <small>Tổng lượt cảnh báo CDSS</small>
            <div>
              <strong>{stats.cdssAlertCount}</strong>
            </div>
          </div>
        </div>
      )}

      <section className="card">
        <div className="pad filters" style={{ gridTemplateColumns: '2fr 1fr 1fr' }}>
          <input
            type="search"
            placeholder="Tìm sinh viên, mã SV, email, mã BA..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select value={className} onChange={(e) => setClassName(e.target.value)}>
            <option value="">Tất cả lớp</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="draft">Đang nháp</option>
            <option value="submitted">Chờ chấm (Đã nộp)</option>
            <option value="graded">Đã chấm</option>
          </select>
        </div>

        <DataTable
          caption="Danh sách bài nộp của sinh viên"
          headers={['Sinh viên', 'Lớp', 'Ca bài tập', 'Thời gian nộp / sửa', 'Trạng thái', 'Điểm', '']}
          minWidth={860}
        >
          {submissions.map((sub) => (
            <tr key={sub.id}>
              <td>
                <b>{sub.studentName}</b>
                <small>{sub.studentCode || '—'}</small>
              </td>
              <td>{sub.className || '—'}</td>
              <td>
                <b>{sub.patientCode}</b>
                <small>{sub.exerciseTitle || ''}</small>
              </td>
              <td>
                {sub.submittedAt ? (
                  <>
                    <b>{new Date(sub.submittedAt).toLocaleString('vi-VN')}</b>
                    {sub.snapshot?.lastEditedAt && (
                      <small>
                        Chỉnh cuối: {new Date(sub.snapshot.lastEditedAt).toLocaleString('vi-VN')}
                      </small>
                    )}
                  </>
                ) : (
                  <small>Nháp · {new Date(sub.updatedAt).toLocaleString('vi-VN')}</small>
                )}
              </td>
              <td>
                <span
                  className={`pill ${
                    sub.status === 'draft' ? 's1' : sub.status === 'submitted' ? 's0' : ''
                  }`}
                >
                  {sub.status === 'draft'
                    ? 'Nháp'
                    : sub.status === 'submitted'
                    ? 'Chờ chấm'
                    : 'Đã chấm'}
                </span>
              </td>
              <td>{sub.score != null ? <b className="green">{sub.score} / 10</b> : '—'}</td>
              <td>
                <div className="row wrap" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="compact primary"
                    onClick={() => openGrade(sub)}
                  >
                    {sub.status === 'graded' ? 'Xem / Sửa điểm' : 'Chấm bài'}
                  </button>
                  <button
                    type="button"
                    className="link danger"
                    onClick={() => handleDeleteOne(sub)}
                  >
                    Xóa
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {!submissions.length && (
            <tr>
              <td colSpan={7} className="muted">
                Chưa có bài nộp nào phù hợp bộ lọc.
              </td>
            </tr>
          )}
        </DataTable>
      </section>

      <ModalDialog
        open={gradingItem != null}
        title={
          gradingItem
            ? `Chấm bài · ${gradingItem.studentName} (${gradingItem.patientCode})`
            : ''
        }
        onClose={() => setGradingItem(null)}
        width="min(860px, 96vw)"
      >
        {gradingItem && (
          <form className="stack" onSubmit={handleSaveGrade}>
            <div className="note stack" style={{ gap: 4 }}>
              <b>{gradingItem.exerciseTitle}</b>
              <small>
                Mã SV: {gradingItem.studentCode || '—'}
                {gradingItem.className ? ` · Lớp: ${gradingItem.className}` : ''} · Nộp bài:{' '}
                {gradingItem.submittedAt
                  ? new Date(gradingItem.submittedAt).toLocaleString('vi-VN')
                  : 'Đang lưu nháp'}
              </small>
              <small>
                Lần chỉnh hồ sơ gần nhất:{' '}
                {gradingItem.snapshot?.lastEditedAt
                  ? new Date(gradingItem.snapshot.lastEditedAt).toLocaleString('vi-VN')
                  : 'Không chỉnh sửa hồ sơ'}
                {' · '}Cập nhật bài làm: {new Date(gradingItem.updatedAt).toLocaleString('vi-VN')}
              </small>
            </div>

            {gradingItem.snapshot && (
              <details open>
                <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--g)' }}>
                  Thao tác, đơn thuốc &amp; lịch sử chỉnh sửa của sinh viên
                </summary>
                <div
                  className="stack"
                  style={{
                    marginTop: 8,
                    background: '#f7faf9',
                    border: '1px solid var(--line)',
                    borderRadius: 10,
                    padding: 12,
                    gap: 10,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <small style={{ fontWeight: 700 }}>Mốc &amp; đơn thuốc tại thời điểm nộp</small>
                    <div>
                      <b>{gradingItem.snapshot.when}</b>
                    </div>
                    <div style={{ marginTop: 4 }}>{gradingItem.snapshot.meds}</div>
                    <small style={{ marginTop: 4 }}>LIS: {gradingItem.snapshot.labs}</small>
                  </div>

                  <div>
                    <small style={{ fontWeight: 700 }}>
                      Nhật ký thao tác &amp; chỉnh sửa ({gradingItem.snapshot.practiceActions?.length || 0})
                    </small>
                    {gradingItem.snapshot.practiceActions?.length ? (
                      <div className="stack" style={{ gap: 6, marginTop: 4 }}>
                        {gradingItem.snapshot.practiceActions.map((act, i) => (
                          <div
                            key={i}
                            style={{
                              background: 'white',
                              border: '1px solid var(--line)',
                              borderRadius: 7,
                              padding: '6px 10px',
                            }}
                          >
                            <small>{act.time}</small>
                            <div>
                              <b>{act.action}:</b> {act.detail}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="muted">Sinh viên chưa chỉnh sửa hồ sơ / đơn thuốc trên ca này.</div>
                    )}
                  </div>

                  <div>
                    <small style={{ fontWeight: 700 }}>
                      Cảnh báo CDSS đã gặp trên ca này ({gradingItem.snapshot.cdssEvents?.length || 0})
                    </small>
                    {gradingItem.snapshot.cdssEvents?.length ? (
                      <div className="stack" style={{ gap: 6, marginTop: 4 }}>
                        {gradingItem.snapshot.cdssEvents.map((ev, i) => (
                          <div
                            key={i}
                            style={{
                              background: 'white',
                              border: '1px solid var(--line)',
                              borderRadius: 7,
                              padding: '6px 10px',
                            }}
                          >
                            <div className="between wrap">
                              <span>
                                <span className={`pill s${ev.mode}`}>{MODES[ev.mode] || 'CDSS'}</span>{' '}
                                <b>{ev.drug}</b> · {ev.orderSummary}
                              </span>
                              <small>{ev.time}</small>
                            </div>
                            <small style={{ marginTop: 2 }}>
                              Phản hồi: <b>{ev.action}</b>
                              {ev.reason ? ` — Lý do: ${ev.reason}` : ''}
                            </small>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="muted">Chưa có lượt cảnh báo CDSS nào trên ca này.</div>
                    )}
                  </div>
                </div>
              </details>
            )}

            <div>
              <small style={{ fontWeight: 700, marginBottom: 4 }}>Câu trả lời của sinh viên</small>
              <div
                style={{
                  background: '#f7faf9',
                  padding: 12,
                  borderRadius: 8,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {gradingItem.answer || '—'}
              </div>
            </div>

            <div>
              <small style={{ fontWeight: 700, marginBottom: 4 }}>Nguồn đã tra cứu</small>
              <div
                style={{
                  background: '#f7faf9',
                  padding: 12,
                  borderRadius: 8,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {gradingItem.refs || '—'}
              </div>
            </div>

            {gradingItem.selfAssessmentHint && (
              <div className="alert" style={{ margin: 0 }}>
                <b>Đáp án / Gợi ý chấm điểm</b>
                <p style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>
                  {gradingItem.selfAssessmentHint}
                </p>
              </div>
            )}

            <label>
              Điểm (0 – 10)
              <input
                type="number"
                step="0.25"
                min={0}
                max={10}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                required
              />
            </label>

            <label>
              Nhận xét của giảng viên
              <textarea
                rows={3}
                placeholder="Góp ý chuyên môn cho sinh viên..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </label>

            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Đang lưu...' : 'Lưu điểm & nhận xét'}
            </button>
          </form>
        )}
      </ModalDialog>
    </>
  );
};
