import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/constants';

export const PatientBanner: React.FC<{ title?: string }> = ({ title }) => {
  const { user } = useAuth();
  const {
    patientState,
    setPickerOpen,
    openOrderModal,
    startPracticeAt,
    refreshPatient,
    toast,
  } = useApp();
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const navigate = useNavigate();

  if (!patientState) return null;

  const isStudentMode = (user?.role ?? 'student') === 'student';
  const { patient, effective, visibleFrames } = patientState;
  const latestFrame = visibleFrames[visibleFrames.length - 1];
  const [mainDx, ...otherDx] = effective.dx.split('|');
  const initials = effective.name
    .split(/\s+/)
    .slice(-2)
    .map((x) => x[0])
    .join('');

  const backToOriginal = async () => {
    try {
      await apiRequest(`/api/practice/${patient.code}`, { method: 'DELETE' });
      await refreshPatient(patient.code);
      toast('Đã quay về hồ sơ chính.');
    } catch {
      toast('Không thể quay về hồ sơ chính.', 's2');
    }
  };

  return (
    <>
      <div className="between wrap">
        <h1>{title || 'Bệnh án bệnh nhân'}</h1>
        <div className="row wrap">
          {isStudentMode && (
            <button type="button" onClick={() => navigate('/')}>
              ← Danh sách
            </button>
          )}
          <button type="button" onClick={() => setPickerOpen(true)}>
            <Icon id={1} size={17} />
            Đổi bệnh nhân
            <Icon id={11} size={14} />
          </button>
          {effective.dischargeDate ? (
            <span className="pill s0">Đã ra viện</span>
          ) : (
            <button type="button" className="primary" onClick={() => openOrderModal()}>
              <Icon id={10} size={17} />
              Kê đơn thuốc
            </button>
          )}
        </div>
      </div>

      <section className="card pad info">
        <div className="between wrap">
          <div className="row">
            <div className="avatar big">{initials}</div>
            <div>
              <h2>{effective.name}</h2>
              <small>
                {patient.code} &nbsp;•&nbsp; {effective.sex} &nbsp;•&nbsp; {effective.age} tuổi
              </small>
            </div>
          </div>
          <div>
            <small>Khoa điều trị</small>
            <b>{effective.ward}</b>
          </div>
          <div>
            <small>Ngày vào viện</small>
            <b>{formatDate(effective.admitDate)}</b>
          </div>
          <div>
            <small>Cân nặng / Chiều cao</small>
            <b>
              {effective.weight} kg / {effective.height} cm
            </b>
          </div>
          <button type="button" className="link" onClick={() => navigate('/profile')}>
            Hồ sơ <Icon id={17} size={14} />
          </button>
        </div>

        <div className="between split wrap">
          <div>
            <span className="muted">Chẩn đoán chính &nbsp;</span>
            <b>{mainDx}</b>
          </div>
          <div className="row wrap">
            {effective.pregnancyWeek ? (
              <span className="pill s0">Thai {effective.pregnancyWeek} tuần</span>
            ) : null}
            {effective.allergies ? (
              <span className="pill s2">
                <Icon id={18} size={14} /> Dị ứng {effective.allergies}
              </span>
            ) : (
              <span className="pill">Chưa ghi nhận dị ứng</span>
            )}
          </div>
        </div>

        <div className="row wrap" style={{ marginTop: 10 }}>
          <span className="muted">Bệnh mắc kèm</span>
          {otherDx.length ? (
            otherDx.map((dx, i) => (
              <span key={i} className="pill s0">
                {dx.trim()}
              </span>
            ))
          ) : (
            <span className="muted">Chưa ghi nhận</span>
          )}
        </div>

        <div className="casebar">
          {effective.isPractice ? (
            <span className="pill s1">
              Bản thực hành · {formatDate(latestFrame?.day)} · {latestFrame?.visitTime}
            </span>
          ) : (
            <span className={`pill ${effective.dischargeDate ? 's0' : ''}`}>
              {effective.dischargeDate
                ? `Ra viện · ${formatDate(effective.dischargeDate)} 12:00`
                : 'Đang điều trị'}
            </span>
          )}
          <small>
            {visibleFrames.length} mốc · Cập nhật {formatDate(latestFrame?.day)} ·{' '}
            {latestFrame?.visitTime}
          </small>
          <div className="row wrap" style={{ marginLeft: 'auto' }}>
            {effective.isPractice && (
              <button type="button" className="compact" onClick={backToOriginal}>
                Trở về hồ sơ chính
              </button>
            )}
            <button
              type="button"
              className="compact"
              onClick={() => setMilestoneOpen(true)}
            >
              Thực hành theo mốc <Icon id={17} size={14} />
            </button>
          </div>
        </div>
      </section>

      {isStudentMode && (
        <nav className="patient-tabs" aria-label="Các mục của ca bệnh">
          <NavLink to="/overview" className={({ isActive }) => `patient-tab ${isActive ? 'on' : ''}`}>
            <Icon id={0} size={15} />
            <span>Tổng quan</span>
          </NavLink>
          <NavLink to="/profile" className={({ isActive }) => `patient-tab ${isActive ? 'on' : ''}`}>
            <Icon id={2} size={15} />
            <span>Hồ sơ &amp; Diễn biến</span>
          </NavLink>
          <NavLink to="/lis" className={({ isActive }) => `patient-tab ${isActive ? 'on' : ''}`}>
            <Icon id={4} size={15} />
            <span>Xét nghiệm · LIS</span>
          </NavLink>
          <NavLink to="/pacs" className={({ isActive }) => `patient-tab ${isActive ? 'on' : ''}`}>
            <Icon id={5} size={15} />
            <span>Hình ảnh · PACS</span>
            {patient.hasPacs && <span className="tab-dot" title="Có hình ảnh PACS" />}
          </NavLink>
          <NavLink to="/treatment" className={({ isActive }) => `patient-tab ${isActive ? 'on' : ''}`}>
            <Icon id={3} size={15} />
            <span>Kê đơn &amp; Điều trị</span>
            <span className="tab-count">{effective.meds.length}</span>
          </NavLink>
          <NavLink to="/exercises" className={({ isActive }) => `patient-tab ${isActive ? 'on' : ''}`}>
            <Icon id={7} size={15} />
            <span>Bài tập &amp; Nộp bài</span>
          </NavLink>
        </nav>
      )}

      <ModalDialog
        open={milestoneOpen}
        title="Chọn thời điểm thực hành"
        onClose={() => setMilestoneOpen(false)}
      >
        <p>
          <b>{patient.name}</b> · Một bản sao thực hành riêng cho tài khoản của bạn sẽ mở với
          thuốc và xét nghiệm tại mốc đã chọn. Thông tin các ngày sau được ẩn.
        </p>
        <div className="stack">
          {patient.frames.map((frame) => (
            <button
              key={frame.frameIndex}
              type="button"
              className="pick"
              onClick={async () => {
                await startPracticeAt(frame.frameIndex);
                setMilestoneOpen(false);
                navigate('/treatment');
              }}
            >
              <span>
                <b>
                  {formatDate(frame.day)} · {frame.visitTime}
                </b>
                <small>{frame.evalText}</small>
                <small>
                  {frame.meds.length} thuốc · K⁺ {frame.labs[0] ?? '—'} mmol/L · Creatinin{' '}
                  {frame.labs[1] ?? '—'} µmol/L
                </small>
              </span>
              <Icon id={17} size={16} />
            </button>
          ))}
        </div>
      </ModalDialog>
    </>
  );
};
