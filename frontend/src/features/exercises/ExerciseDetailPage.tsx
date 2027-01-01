import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/Icons';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { ExerciseSnapshot, ExerciseSubmission } from '../../types';
import { PatientBanner } from '../emr/PatientBanner';
import { PrintableWorkPaper } from './PrintableWorkPaper';

interface ExerciseDetailResponse {
  exercise: {
    id: string;
    patientCode: string;
    caseIndex: number;
    title: string;
    prompt: string;
    selfAssessmentHint: string | null;
    hintLocked: boolean;
    demoDrug: string | null;
    sourceNote: string | null;
  };
  submission: ExerciseSubmission | null;
  patientSummary: {
    code: string;
    name: string;
    ward: string;
    isActive: boolean;
    dischargeDate: string | null;
  };
}

export const ExerciseDetailPage: React.FC = () => {
  const { user, refreshMe } = useAuth();
  const {
    patientCode,
    patientState,
    startPracticeAt,
    openOrderModal,
    refreshPatient,
    toast,
  } = useApp();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<ExerciseDetailResponse | null>(null);
  const [studentName, setStudentName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [className, setClassName] = useState('');
  const [answer, setAnswer] = useState('');
  const [refs, setRefs] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [printSnapshot, setPrintSnapshot] = useState<ExerciseSnapshot | null>(null);

  const loadExercise = useCallback(async () => {
    try {
      const res = await apiRequest<ExerciseDetailResponse>(`/api/exercises/${patientCode}`);
      setDetail(res);
      setStudentName(
        res.submission?.studentName ||
          (user?.fullName === 'Sinh viên thực hành' ? '' : user?.fullName || '')
      );
      setStudentCode(res.submission?.studentCode || user?.studentCode || '');
      setClassName(res.submission?.className || user?.className || '');
      setAnswer(res.submission?.answer || '');
      setRefs(res.submission?.refs || '');
      setDirty(false);
      setPrintSnapshot(res.submission?.snapshot ?? null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không tải được bài tập.', 's2');
    }
  }, [patientCode, toast, user]);

  useEffect(() => {
    loadExercise();
  }, [loadExercise]);

  useEffect(() => {
    const clearPrint = () => {
      document.body.classList.remove('printingWork');
    };
    window.addEventListener('afterprint', clearPrint);
    return () => window.removeEventListener('afterprint', clearPrint);
  }, []);

  if (!detail || !patientState) {
    return <div className="card pad">Đang tải bài tập...</div>;
  }

  const { exercise, submission } = detail;
  const { patient, effective } = patientState;

  const handleSaveDraft = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ submission: ExerciseSubmission }>(
        `/api/exercises/${patientCode}/draft`,
        {
          method: 'PUT',
          body: JSON.stringify({ studentName, studentCode, className, answer, refs }),
        }
      );
      setDetail((prev) => (prev ? { ...prev, submission: res.submission } : prev));
      await refreshMe();
      setDirty(false);
      toast('Đã lưu nháp bài làm trên hệ thống.', 's0');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không lưu được nháp.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim() || !refs.trim()) {
      toast('Vui lòng nhập đầy đủ nhận xét và nguồn đã tra cứu.', 's1');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        submission: ExerciseSubmission;
        selfAssessmentHint: string;
      }>(`/api/exercises/${patientCode}/submit`, {
        method: 'POST',
        body: JSON.stringify({ studentName, studentCode, className, answer, refs }),
      });
      await refreshMe();
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              submission: res.submission,
              exercise: {
                ...prev.exercise,
                selfAssessmentHint: res.selfAssessmentHint,
                hintLocked: false,
              },
            }
          : prev
      );
      setPrintSnapshot(res.submission.snapshot);
      setDirty(false);
      toast('Đã nộp bài thành công! Gợi ý tự đánh giá đã được mở khóa.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể nộp bài.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoOrder = async () => {
    if (!exercise.demoDrug) return;
    if (effective.dischargeDate || (patient.caseIndex === 22 && !effective.isPractice)) {
      const targetFrame = patient.caseIndex === 22 ? 2 : 0;
      const started = await startPracticeAt(targetFrame);
      if (!started) return;
    }
    const existingIdx = effective.meds.findIndex((m) => m[0] === exercise.demoDrug);
    openOrderModal({
      editIndex: existingIdx >= 0 ? existingIdx : null,
      presetDrug: exercise.demoDrug,
      initialMed: existingIdx >= 0 ? effective.meds[existingIdx] : null,
    });
  };

  const handlePrint = () => {
    if (!submission?.snapshot) return;
    setPrintSnapshot(submission.snapshot);
    document.body.classList.add('printingWork');
    const prevTitle = document.title;
    document.title = `EMR-HUP_Bai-tap_${submission.snapshot.pid}${
      submission.snapshot.code ? `_${submission.snapshot.code.replace(/[^a-zA-Z0-9_-]/g, '_')}` : ''
    }`;
    setTimeout(() => {
      try {
        window.print();
      } finally {
        document.body.classList.remove('printingWork');
        document.title = prevTitle;
      }
    }, 60);
  };

  const handleResetCase = async () => {
    if (
      !window.confirm(
        'Khôi phục hồ sơ, xóa bản thực hành và bài làm của ca này? Lịch sử cảnh báo CDSS vẫn được giữ.'
      )
    ) {
      return;
    }
    try {
      await apiRequest(`/api/practice/${patientCode}?resetAll=true`, { method: 'DELETE' });
      await refreshPatient(patientCode);
      await loadExercise();
      toast('Đã khôi phục ca về trạng thái ban đầu.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể khôi phục ca.', 's2');
    }
  };

  const canPrint = Boolean(submission?.snapshot && !dirty);
  const isLecturer = user?.role === 'lecturer' || user?.role === 'admin';

  return (
    <>
      <PatientBanner
        title={
          isLecturer
            ? `Đề & Đáp án · Ca ${String(exercise.caseIndex + 1).padStart(2, '0')}`
            : `Bài tập ${String(exercise.caseIndex + 1).padStart(2, '0')}`
        }
      />

      <section className="card">
        <div className="pad stack">
          <div className="between wrap">
            <h2>{exercise.title}</h2>
            <div className="row wrap">
              {isLecturer ? (
                <>
                  <button
                    type="button"
                    className="compact"
                    onClick={() => navigate('/instructor/patients')}
                  >
                    Sửa ca bệnh
                  </button>
                  <button
                    type="button"
                    className="compact primary"
                    onClick={() => navigate('/instructor')}
                  >
                    Mở màn hình Chấm bài
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="compact"
                    onClick={() => navigate('/progress')}
                  >
                    Xem tiến độ bài tập
                  </button>
                  {submission?.status === 'graded' && (
                    <span className="pill">Điểm: {submission.score} / 10</span>
                  )}
                  {submission?.status === 'submitted' && (
                    <span className="pill">Đã nộp bài</span>
                  )}
                  {submission?.status === 'draft' && (
                    <span className="pill s1">Bản nháp</span>
                  )}
                </>
              )}
            </div>
          </div>

          <p>{exercise.prompt}</p>

          {exercise.demoDrug && (
            <div className="note stack">
              <div>
                {exercise.sourceNote
                  ? `Nguyễn Trọng Toàn (2023) · ${exercise.sourceNote}`
                  : 'Tham khảo nhãn thuốc (DailyMed / eMC)'}
              </div>
              <div className="row wrap">
                <button
                  type="button"
                  className="primary"
                  onClick={handleDemoOrder}
                >
                  {[13, 14].includes(exercise.caseIndex)
                    ? `Rà soát y lệnh ${exercise.demoDrug}`
                    : `Thử kê ${exercise.demoDrug}`}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/lookup')}
                >
                  Mở Tra cứu thuốc
                </button>
              </div>
            </div>
          )}

          {!isLecturer && submission?.lecturerFeedback && (
            <div className="alert s0">
              <b>Nhận xét của giảng viên</b>
              <p style={{ marginTop: 4 }}>{submission.lecturerFeedback}</p>
            </div>
          )}

          {!isLecturer && (
            <form className="stack split" onSubmit={handleSubmit}>
              <h3>
                <Icon id={2} /> Bài làm của sinh viên
              </h3>

              <div className="filters" style={{ gridTemplateColumns: '1.4fr 1fr 1fr' }}>
                <label>
                  Họ và tên
                  <input
                    placeholder="Nguyễn Văn A"
                    value={studentName}
                    onChange={(e) => {
                      setStudentName(e.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
                <label>
                  Mã sinh viên
                  <input
                    placeholder="2201001"
                    value={studentCode}
                    onChange={(e) => {
                      setStudentCode(e.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
                <label>
                  Lớp
                  <input
                    placeholder="Dược K77A"
                    value={className}
                    onChange={(e) => {
                      setClassName(e.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
              </div>

              <label>
                Nhận xét của sinh viên *
                <textarea
                  rows={6}
                  placeholder="Trình bày câu trả lời và căn cứ lâm sàng cho nhận xét..."
                  value={answer}
                  onChange={(e) => {
                    setAnswer(e.target.value);
                    setDirty(true);
                  }}
                  required
                />
              </label>

              <label>
                Nguồn đã tra cứu *
                <textarea
                  rows={3}
                  placeholder="Ghi tên tài liệu, hướng dẫn hoặc đường dẫn. Mỗi nguồn một dòng."
                  value={refs}
                  onChange={(e) => {
                    setRefs(e.target.value);
                    setDirty(true);
                  }}
                  required
                />
              </label>

              <div className="row wrap">
                <button type="submit" className="primary" disabled={busy}>
                  {busy ? 'Đang gửi...' : 'Nộp bài làm'}
                </button>
                <button type="button" disabled={busy} onClick={handleSaveDraft}>
                  Lưu nháp
                </button>
                {canPrint && (
                  <button type="button" onClick={handlePrint}>
                    <Icon id={2} size={16} /> In / Lưu PDF
                  </button>
                )}
              </div>

              <small role="status">
                {dirty
                  ? 'Đã sửa nội dung. Bấm “Nộp bài làm” để cập nhật bản nộp và bản in PDF.'
                  : submission?.submittedAt
                  ? `Đã nộp lúc ${new Date(submission.submittedAt).toLocaleString('vi-VN')} · Có thể chọn “In / Lưu PDF”.`
                  : 'Điền hai mục có dấu * rồi bấm Nộp bài làm để mở khóa gợi ý tự đánh giá.'}
              </small>
            </form>
          )}

          {exercise.hintLocked ? (
            <div className="note" style={{ background: '#f5f7f6', color: '#50646a' }}>
              🔒 <b>Gợi ý tự đánh giá</b> sẽ tự động mở khóa sau khi bạn nộp bài làm.
            </div>
          ) : (
            <div className="alert" style={{ margin: 0 }}>
              <b>{isLecturer ? 'Đáp án / Gợi ý chấm điểm' : 'Gợi ý tự đánh giá theo hồ sơ ban đầu'}</b>
              <p style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                {exercise.selfAssessmentHint || 'Chưa nhập đáp án gợi ý cho ca này.'}
              </p>
            </div>
          )}

          {!isLecturer && (
            <div>
              <button type="button" onClick={handleResetCase}>
                Khôi phục ca ban đầu
              </button>
            </div>
          )}
        </div>
      </section>

      {createPortal(<PrintableWorkPaper snapshot={printSnapshot} />, document.body)}
    </>
  );
};
