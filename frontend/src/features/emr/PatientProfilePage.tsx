import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/constants';
import { EffectivePatientState } from '../../types';
import { PatientBanner } from './PatientBanner';

export const PatientProfilePage: React.FC = () => {
  const { patientState, setPatientStateDirect, startPracticeAt, toast } = useApp();
  const navigate = useNavigate();

  const [editOpen, setEditOpen] = useState(false);
  const [noteA, setNoteA] = useState('');
  const [noteB, setNoteB] = useState('');

  const [formAge, setFormAge] = useState('');
  const [formSex, setFormSex] = useState<'Nam' | 'Nữ'>('Nam');
  const [formWeight, setFormWeight] = useState('');
  const [formHeight, setFormHeight] = useState('');
  const [formWeek, setFormWeek] = useState('');
  const [formAllergy, setFormAllergy] = useState('');
  const [formDx, setFormDx] = useState('');

  if (!patientState) return null;
  const { patient, effective, visibleFrames } = patientState;
  const firstFrame = visibleFrames[0];
  const lastFrame = visibleFrames[visibleFrames.length - 1];

  const openEdit = () => {
    setFormAge(String(effective.age));
    setFormSex(effective.sex === 'Nữ' ? 'Nữ' : 'Nam');
    setFormWeight(String(effective.weight));
    setFormHeight(String(effective.height));
    setFormWeek(effective.pregnancyWeek != null ? String(effective.pregnancyWeek) : '');
    setFormAllergy(effective.allergies);
    setFormDx(effective.dx);
    setEditOpen(true);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await apiRequest<EffectivePatientState>(
        `/api/practice/${patient.code}/profile`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            age: Number(formAge),
            sex: formSex,
            weight: Number(formWeight),
            height: Number(formHeight),
            pregnancyWeek: formWeek ? Number(formWeek) : null,
            allergies: formAllergy,
            dx: formDx,
          }),
        }
      );
      setPatientStateDirect(updated);
      setEditOpen(false);
      toast('Đã cập nhật hồ sơ thực hành.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể lưu hồ sơ.', 's2');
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
      toast('Đã lưu ghi chép thực hành.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể lưu ghi chép.', 's2');
    }
  };

  const hoursDiff = lastFrame.hoursOffset - firstFrame.hoursOffset;

  return (
    <>
      <PatientBanner title="Hồ sơ bệnh án" />

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={2} /> Tiền sử bệnh và sử dụng thuốc
          </h3>
        </div>
        <div className="pad tw" style={{ paddingTop: 0 }}>
          <div>
            <small>Tiền sử bệnh</small>
            {patient.history}
          </div>
          <div>
            <small>Thuốc trước khi vào viện</small>
            {patient.priorMeds}
          </div>
          <div>
            <small>Dị ứng đã khai thác</small>
            {effective.allergies || 'Chưa ghi nhận dị ứng thuốc'}
          </div>
          <div>
            <small>Điểm cần đối chiếu</small>
            {patient.clinicalTip}
          </div>
        </div>
      </section>

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={2} /> {effective.dischargeDate ? 'Tổng kết đợt điều trị' : 'Tóm tắt đến mốc đang xem'}
          </h3>
          {!effective.dischargeDate && (
            <button type="button" className="compact" onClick={openEdit}>
              Chỉnh sửa hồ sơ
            </button>
          )}
        </div>
        <div className="pad stack" style={{ paddingTop: 0 }}>
          <div className="note">
            {formatDate(firstFrame.day)} → {formatDate(lastFrame.day)} · {patient.ward} ·{' '}
            {hoursDiff >= 24 ? `${Math.floor(hoursDiff / 24)} ngày ` : ''}
            {hoursDiff % 24} giờ theo dõi
          </div>
          <div className="tw">
            <div>
              <small>{patient.focusMetric}</small>
              <b>
                {firstFrame.focusValue ?? '—'} → {lastFrame.focusValue ?? '—'}
              </b>{' '}
              {patient.focusUnit}
            </div>
            <div>
              <small>Creatinin</small>
              <b>
                {firstFrame.labs[1] ?? '—'} → {lastFrame.labs[1] ?? '—'}
              </b>{' '}
              µmol/L
            </div>
          </div>
          <p>{lastFrame.evalText}</p>
        </div>
      </section>

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={2} /> Diễn biến và y lệnh
          </h3>
          <span className="pill">{visibleFrames.length} mốc hồ sơ</span>
        </div>
        <div className="timeTitle">
          <b>Diễn biến lâm sàng</b>
          <b>Y lệnh và điều trị</b>
        </div>
        {visibleFrames.map((frame, j) => {
          const prevMeds = visibleFrames[j - 1]?.meds || [];
          const isDischarge = j === visibleFrames.length - 1 && Boolean(effective.dischargeDate);
          return (
            <section key={frame.frameIndex} className="visit4">
              <div className="between wrap">
                <div className="row wrap">
                  <span className={`pill ${isDischarge ? 's0' : ''}`}>
                    {formatDate(frame.day)} · {frame.visitTime}
                  </span>
                  <b>
                    {isDischarge
                      ? 'Đánh giá trước ra viện'
                      : j === 0
                      ? 'Tiếp nhận'
                      : j === 3
                      ? 'Đang theo dõi'
                      : 'Đánh giá lại'}
                  </b>
                </div>
                {!effective.isPractice && (
                  <button
                    type="button"
                    className="link"
                    onClick={async () => {
                      await startPracticeAt(j);
                      navigate('/treatment');
                    }}
                  >
                    Thực hành từ đây ↗
                  </button>
                )}
              </div>

              <div className="pair4">
                <div>
                  <p>{frame.evalText}</p>
                  <small style={{ marginTop: 8 }}>
                    {frame.sampleTime} · {frame.vital[0]}/{frame.vital[1]} mmHg · {frame.vital[2]}{' '}
                    lần/phút · SpO₂ {frame.vital[3]}% · {frame.vital[4]} °C
                  </small>
                  <small>
                    {patient.focusMetric} {frame.focusValue ?? '—'} {patient.focusUnit} · Kali{' '}
                    {frame.labs[0] ?? '—'} mmol/L · Creatinin {frame.labs[1] ?? '—'} µmol/L
                  </small>
                  <button type="button" className="link" onClick={() => navigate('/lis')}>
                    Xem phiếu LIS {frame.reportedTime}
                  </button>
                </div>
                <div>
                  <p>{frame.plan}</p>
                  {frame.stoppedMeds.length > 0 && (
                    <small className="danger" style={{ marginTop: 6 }}>
                      Không còn trong đơn tại mốc này · {frame.stoppedMeds.join(', ')}
                    </small>
                  )}
                  <div className="rx4">
                    <small>
                      {isDischarge ? 'Thuốc tiếp tục khi về nhà' : 'Thuốc tại mốc này'}
                    </small>
                    {frame.meds.length ? (
                      frame.meds.map((m, idx) => (
                        <div key={idx}>
                          <b>{m[0]}</b> {m.slice(1, 4).join(' · ')}{' '}
                          {j > 0 && !prevMeds.some((pm) => pm[0] === m[0]) && (
                            <span className="pill s0">Mới</span>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="muted">Không có thuốc trong danh sách tại mốc này.</div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </section>

      <section className="card">
        <div className="between pad">
          <h3>
            <Icon id={2} /> Ghi chép thực hành
          </h3>
          <span className="pill s0">Lưu theo tài khoản</span>
        </div>
        <div className="pad stack" style={{ paddingTop: 0 }}>
          {effective.dischargeDate ? (
            <p className="muted">
              Chọn một mốc ở trên để mở bản thực hành trước khi thêm ghi chép mới.
            </p>
          ) : (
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
        open={editOpen}
        title="Cập nhật hồ sơ thực hành"
        onClose={() => setEditOpen(false)}
      >
        <form className="stack" onSubmit={saveProfile}>
          <div className="tw">
            <label>
              Tuổi
              <input
                type="number"
                min={1}
                max={120}
                value={formAge}
                onChange={(e) => setFormAge(e.target.value)}
                required
              />
            </label>
            <label>
              Giới tính
              <select
                value={formSex}
                onChange={(e) => setFormSex(e.target.value as 'Nam' | 'Nữ')}
              >
                <option value="Nam">Nam</option>
                <option value="Nữ">Nữ</option>
              </select>
            </label>
            <label>
              Cân nặng (kg)
              <input
                type="number"
                step="any"
                min={1}
                max={350}
                value={formWeight}
                onChange={(e) => setFormWeight(e.target.value)}
                required
              />
            </label>
            <label>
              Chiều cao (cm)
              <input
                type="number"
                step="any"
                min={30}
                max={250}
                value={formHeight}
                onChange={(e) => setFormHeight(e.target.value)}
                required
              />
            </label>
            <label>
              Tuần thai (để trống nếu không áp dụng)
              <input
                type="number"
                min={1}
                max={42}
                value={formWeek}
                onChange={(e) => setFormWeek(e.target.value)}
              />
            </label>
            <label>
              Dị ứng (cách nhau bằng dấu phẩy)
              <input
                value={formAllergy}
                onChange={(e) => setFormAllergy(e.target.value)}
              />
            </label>
          </div>
          <label>
            Chẩn đoán chính trước, ngăn cách bằng |
            <input
              value={formDx}
              onChange={(e) => setFormDx(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="primary">
            Lưu hồ sơ
          </button>
        </form>
      </ModalDialog>
    </>
  );
};
