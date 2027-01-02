import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { formatDate, ROUTES, TESTS, UNITS } from '../../lib/constants';
import { ClinicalFrame, EffectivePatientState, MedTuple, PatientListItem } from '../../types';

interface MedDraft {
  drug: string;
  dose: string;
  route: string;
  freq: string;
}

interface FrameDraft {
  day: string;
  sampleTime: string;
  reportedTime: string;
  visitTime: string;
  vital: string[];
  labs: string[];
  focusValue: string;
  meds: MedDraft[];
  stoppedMedsText: string;
  evalText: string;
  plan: string;
}

const emptyMed = (): MedDraft => ({ drug: '', dose: '', route: 'Uống', freq: '' });

const addDaysIso = (isoDate: string, days: number) => {
  const t = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(t)) return isoDate;
  return new Date(t + days * 86400000).toISOString().slice(0, 10);
};

const emptyFrame = (day: string): FrameDraft => ({
  day,
  sampleTime: '06:00',
  reportedTime: '06:45',
  visitTime: '07:00',
  vital: ['120', '80', '76', '98', '36.7'],
  labs: ['4.2', '80', '5.2', '138', '1.2', ''],
  focusValue: '',
  meds: [emptyMed()],
  stoppedMedsText: '',
  evalText: '',
  plan: '',
});

const fromFrameRecord = (f: ClinicalFrame): FrameDraft => ({
  day: f.day,
  sampleTime: f.sampleTime || '06:00',
  reportedTime: f.reportedTime || '06:45',
  visitTime: f.visitTime || '07:00',
  vital:
    f.vital && f.vital.length === 5
      ? f.vital.map((v) => String(v))
      : ['120', '80', '76', '98', '36.7'],
  labs: [0, 1, 2, 3, 4, 5].map((i) => (f.labs?.[i] == null ? '' : String(f.labs[i]))),
  focusValue: f.focusValue == null ? '' : String(f.focusValue),
  meds: (f.meds || []).map((m) => ({
    drug: m[0] || '',
    dose: m[1] || '',
    route: m[2] || 'Uống',
    freq: m[3] || '',
  })),
  stoppedMedsText: (f.stoppedMeds || []).join(', '),
  evalText: f.evalText || '',
  plan: f.plan || '',
});

export const PatientManagerPage: React.FC = () => {
  const { patientsList, refreshPatientsList, refreshPatient, setPatientCode, pharmacyMeta, toast } =
    useApp();
  const navigate = useNavigate();

  const [q, setQ] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingPacs, setUploadingPacs] = useState(false);

  // Part 1: Patient Info
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [sex, setSex] = useState<'Nam' | 'Nữ'>('Nam');
  const [age, setAge] = useState('55');
  const [weight, setWeight] = useState('60');
  const [height, setHeight] = useState('165');
  const [ward, setWard] = useState('Nội tim mạch');
  const [pregnancyWeek, setPregnancyWeek] = useState('');
  const [treatmentStatus, setTreatmentStatus] = useState<'active' | 'discharged'>('active');
  const [admitDate, setAdmitDate] = useState(new Date().toISOString().slice(0, 10));
  const [dischargeDate, setDischargeDate] = useState('');
  const [allergies, setAllergies] = useState('');
  const [dx, setDx] = useState('');
  const [story, setStory] = useState('');
  const [history, setHistory] = useState('');
  const [priorMeds, setPriorMeds] = useState('');
  const [clinicalTip, setClinicalTip] = useState('');
  const [focusMetric, setFocusMetric] = useState('INR');
  const [focusUnit, setFocusUnit] = useState('lần');

  // Part 2: Timeline frames
  const [frames, setFrames] = useState<FrameDraft[]>([emptyFrame(new Date().toISOString().slice(0, 10))]);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);

  // Part 3: PACS
  const [hasPacs, setHasPacs] = useState(false);
  const [pacsFinding, setPacsFinding] = useState('');
  const [pacsImageUrl, setPacsImageUrl] = useState('');

  // Part 4: Exercise
  const [exTitle, setExTitle] = useState('');
  const [exPrompt, setExPrompt] = useState('');
  const [exHint, setExHint] = useState('');
  const [exDemoDrug, setExDemoDrug] = useState('');
  const [exSourceNote, setExSourceNote] = useState('');

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return patientsList;
    return patientsList.filter((p) =>
      `${p.code} ${p.name} ${p.ward} ${p.dx}`.toLowerCase().includes(query)
    );
  }, [patientsList, q]);

  const activeFrame = frames[activeFrameIdx] || frames[0];

  const updateActiveFrame = (updater: (prev: FrameDraft) => FrameDraft) => {
    setFrames((prev) => prev.map((f, i) => (i === activeFrameIdx ? updater(f) : f)));
  };

  const openCreate = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingCode(null);
    setCode('');
    setName('');
    setSex('Nam');
    setAge('55');
    setWeight('60');
    setHeight('165');
    setWard('Nội tim mạch');
    setPregnancyWeek('');
    setTreatmentStatus('active');
    setAdmitDate(today);
    setDischargeDate('');
    setAllergies('');
    setDx('');
    setStory('');
    setHistory('');
    setPriorMeds('');
    setClinicalTip('');
    setFocusMetric('INR');
    setFocusUnit('lần');
    setFrames([emptyFrame(today)]);
    setActiveFrameIdx(0);
    setHasPacs(false);
    setPacsFinding('');
    setPacsImageUrl('');
    setExTitle('');
    setExPrompt('');
    setExHint('');
    setExDemoDrug('');
    setExSourceNote('');
    setModalOpen(true);
  };

  const openEdit = async (item: PatientListItem) => {
    setBusy(true);
    try {
      const [pRes, exRes] = await Promise.all([
        apiRequest<EffectivePatientState>(`/api/patients/${item.code}`),
        apiRequest<{
          exercise: {
            title: string;
            prompt: string;
            selfAssessmentHint: string | null;
            demoDrug: string | null;
            sourceNote: string | null;
          };
        }>(`/api/exercises/${item.code}`),
      ]);
      const p = pRes.patient;
      setEditingCode(p.code);
      setCode(p.code);
      setName(p.name);
      setSex(p.sex === 'Nữ' ? 'Nữ' : 'Nam');
      setAge(String(p.age));
      setWeight(String(p.weight));
      setHeight(String(p.height));
      setWard(p.ward);
      setPregnancyWeek(p.pregnancyWeek != null ? String(p.pregnancyWeek) : '');
      setTreatmentStatus(p.dischargeDate ? 'discharged' : 'active');
      setAdmitDate(p.admitDate);
      setDischargeDate(p.dischargeDate || '');
      setAllergies(p.allergies || '');
      setDx(p.dx);
      setStory(p.story || '');
      setHistory(p.history || '');
      setPriorMeds(p.priorMeds || '');
      setClinicalTip(p.clinicalTip || '');
      setFocusMetric(p.focusMetric || 'Creatinin');
      setFocusUnit(p.focusUnit || 'µmol/L');
      setFrames(
        p.frames && p.frames.length > 0
          ? p.frames.map(fromFrameRecord)
          : [emptyFrame(p.admitDate)]
      );
      setActiveFrameIdx(0);
      setHasPacs(Boolean(p.hasPacs || p.pacsImageUrl));
      setPacsFinding(p.pacsFinding || '');
      setPacsImageUrl(p.pacsImageUrl || '');
      setExTitle(exRes.exercise.title || '');
      setExPrompt(exRes.exercise.prompt || '');
      setExHint(exRes.exercise.selfAssessmentHint || '');
      setExDemoDrug(exRes.exercise.demoDrug || '');
      setExSourceNote(exRes.exercise.sourceNote || '');
      setModalOpen(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không tải được ca bệnh.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const addNewFrame = () => {
    const lastDay = frames[frames.length - 1]?.day || admitDate;
    const next = [...frames, emptyFrame(addDaysIso(lastDay, 1))];
    setFrames(next);
    setActiveFrameIdx(next.length - 1);
  };

  const cloneCurrentFrame = () => {
    const src = activeFrame;
    const cloned: FrameDraft = {
      ...structuredClone(src),
      day: addDaysIso(src.day, 1),
      stoppedMedsText: '',
    };
    const next = [...frames, cloned];
    setFrames(next);
    setActiveFrameIdx(next.length - 1);
    toast('Đã nhân bản mốc (+1 ngày). Bạn chỉ cần sửa các chỉ số thay đổi.', 's0');
  };

  const removeCurrentFrame = () => {
    if (frames.length <= 1) {
      toast('Cần giữ lại ít nhất 1 mốc thời gian.', 's1');
      return;
    }
    const next = frames.filter((_, i) => i !== activeFrameIdx);
    setFrames(next);
    setActiveFrameIdx(Math.max(0, activeFrameIdx - 1));
  };

  const handlePacsFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.', 's1');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast('Ảnh PACS tối đa 5 MB.', 's1');
      return;
    }
    setUploadingPacs(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.split(',')[1] || '';
      const res = await apiRequest<{ url: string }>('/api/patients/pacs-upload', {
        method: 'POST',
        body: JSON.stringify({ contentType: file.type, base64 }),
      });
      setPacsImageUrl(res.url);
      setHasPacs(true);
      toast('Đã tải ảnh PACS lên thành công.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Tải ảnh PACS thất bại.', 's2');
    } finally {
      setUploadingPacs(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (treatmentStatus === 'discharged') {
      if (!dischargeDate.trim()) {
        toast('Vui lòng chọn ngày ra viện cho hồ sơ Đã ra viện.', 's1');
        return;
      }
      if (dischargeDate < admitDate) {
        toast('Ngày ra viện phải từ ngày vào viện trở đi.', 's1');
        return;
      }
    }
    setBusy(true);
    try {
      const formattedFrames = frames.map((f, idx) => ({
        frameIndex: idx,
        day: f.day,
        hoursOffset: 0,
        sampleTime: f.sampleTime || '06:00',
        reportedTime: f.reportedTime || '06:45',
        visitTime: f.visitTime || '07:00',
        vital: f.vital.map((v) => Number(v) || 0),
        labs: f.labs.map((v) => (v.trim() === '' ? null : Number(v))),
        focusValue: f.focusValue.trim() === '' ? null : Number(f.focusValue),
        meds: f.meds
          .filter((m) => m.drug.trim())
          .map(
            (m): MedTuple => [
              m.drug.trim(),
              m.dose.trim(),
              m.route.trim() || 'Uống',
              m.freq.trim(),
            ]
          ),
        stoppedMeds: f.stoppedMedsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        evalText: f.evalText.trim(),
        plan: f.plan.trim(),
      }));

      const last = formattedFrames[formattedFrames.length - 1];

      const payload = {
        ...(editingCode ? {} : code.trim() ? { code: code.trim().toUpperCase() } : {}),
        name: name.trim(),
        sex,
        age: Number(age),
        weight: Number(weight),
        height: Number(height),
        ward: ward.trim(),
        pregnancyWeek: pregnancyWeek.trim() ? Number(pregnancyWeek) : null,
        admitDate,
        dischargeDate: treatmentStatus === 'discharged' ? dischargeDate.trim() : null,
        allergies: allergies.trim(),
        dx: dx.trim(),
        story: story.trim(),
        history: history.trim(),
        priorMeds: priorMeds.trim(),
        clinicalTip: clinicalTip.trim(),
        focusMetric: focusMetric.trim() || 'Creatinin',
        focusUnit: focusUnit.trim() || 'µmol/L',
        defaultVital: last.vital,
        defaultLabs: last.labs,
        defaultMeds: last.meds,
        hasPacs: hasPacs || Boolean(pacsImageUrl.trim()),
        pacsFinding: pacsFinding.trim() || null,
        pacsImageUrl: pacsImageUrl.trim() || null,
        frames: formattedFrames,
        exercise:
          exTitle.trim() && exPrompt.trim()
            ? {
                title: exTitle.trim(),
                prompt: exPrompt.trim(),
                selfAssessmentHint: exHint.trim(),
                demoDrug: exDemoDrug.trim() || null,
                sourceNote: exSourceNote.trim() || null,
              }
            : undefined,
      };

      if (editingCode) {
        await apiRequest(`/api/patients/${editingCode}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast(`Đã cập nhật đầy đủ bệnh án ${editingCode}.`);
      } else {
        const res = await apiRequest<{ patient: { code: string } }>('/api/patients', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast(`Đã thêm bệnh án mới: ${res.patient.code}.`);
      }
      setModalOpen(false);
      await refreshPatientsList();
      if (editingCode) await refreshPatient(editingCode);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể lưu bệnh án.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: PatientListItem) => {
    if (
      !window.confirm(
        `Xóa vĩnh viễn bệnh án ${item.code} (${item.name}) cùng bài tập và bài nộp liên quan?`
      )
    ) {
      return;
    }
    try {
      await apiRequest(`/api/patients/${item.code}`, { method: 'DELETE' });
      toast(`Đã xóa bệnh án ${item.code}.`);
      await refreshPatientsList();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể xóa bệnh án.', 's2');
    }
  };

  return (
    <>
      <div className="between wrap">
        <h1>Quản lý bệnh án &amp; đề bài</h1>
        <button type="button" className="primary" onClick={openCreate}>
          <Icon id={10} size={17} /> Thêm bệnh nhân mới
        </button>
      </div>

      <div className="note">
        Hỗ trợ nhập &amp; chỉnh sửa đầy đủ dữ liệu giống hệt 25 ca gốc: thông tin lâm sàng,
        <b> nhiều mốc diễn biến theo ngày</b>, <b>chỉ số theo dõi chính (INR, CRP, eGFR...)</b>,
        <b> tải ảnh PACS thật lên Supabase Storage</b>, cùng đề bài và đáp án chấm điểm.
      </div>

      <section className="card">
        <div className="pad between wrap">
          <input
            type="search"
            style={{ maxWidth: 420 }}
            placeholder="Tìm theo mã BA, họ tên, khoa, chẩn đoán..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <span className="pill">
            {filtered.length} / {patientsList.length} bệnh án
          </span>
        </div>

        <DataTable
          caption="Quản lý danh sách bệnh án"
          headers={['Mã BA', 'Người bệnh', 'Khoa', 'Chẩn đoán chính', 'Trạng thái', 'Thao tác']}
          minWidth={820}
        >
          {filtered.map((item) => (
            <tr key={item.code}>
              <td style={{ whiteSpace: 'nowrap' }}>
                <b>{item.code}</b>
              </td>
              <td>
                <b>{item.name}</b>
                <small>
                  {item.sex} · {item.age} tuổi · {formatDate(item.admitDate)}
                </small>
              </td>
              <td>{item.ward}</td>
              <td>
                {item.mainDx}
                <small>{item.otherDx}</small>
              </td>
              <td>
                <span className={`pill ${item.dischargeDate ? 's0' : ''}`}>
                  {item.dischargeDate ? 'Đã ra viện' : 'Đang điều trị'}
                </span>
              </td>
              <td>
                <div className="row wrap" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setPatientCode(item.code);
                      navigate('/');
                    }}
                  >
                    Mở EMR
                  </button>
                  <button type="button" className="link" onClick={() => openEdit(item)}>
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="link danger"
                    onClick={() => handleDelete(item)}
                  >
                    Xóa
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>

      <ModalDialog
        open={modalOpen}
        title={
          editingCode ? `Chỉnh sửa đầy đủ bệnh án ${editingCode}` : 'Thêm bệnh nhân & bài tập mới'
        }
        onClose={() => setModalOpen(false)}
        width="min(940px, 97vw)"
      >
        <form className="stack" onSubmit={handleSave}>
          <datalist id="pm-drugs">
            {(pharmacyMeta?.activeIngredients || []).map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>

          {/* PART 1 */}
          <h3>1. Thông tin bệnh nhân, chẩn đoán &amp; chỉ số theo dõi chính</h3>
          <div className="tw">
            <label>
              Mã bệnh án (để trống tự sinh)
              <input
                placeholder="VD: BA-26026"
                value={code}
                disabled={Boolean(editingCode)}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <label>
              Họ và tên *
              <input
                placeholder="Nguyễn Văn B"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label>
              Giới tính *
              <select value={sex} onChange={(e) => setSex(e.target.value as 'Nam' | 'Nữ')}>
                <option value="Nam">Nam</option>
                <option value="Nữ">Nữ</option>
              </select>
            </label>
            <label>
              Khoa điều trị *
              <input
                placeholder="Nội tim mạch"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                required
              />
            </label>
            <div className="row">
              <label style={{ flex: 1 }}>
                Tuổi *
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  required
                />
              </label>
              <label style={{ flex: 1 }}>
                Cân nặng (kg)
                <input
                  type="number"
                  step="any"
                  min={0.5}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  required
                />
              </label>
              <label style={{ flex: 1 }}>
                Cao (cm)
                <input
                  type="number"
                  step="any"
                  min={30}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  required
                />
              </label>
            </div>
            <label>
              Tuần thai (để trống nếu không có)
              <input
                type="number"
                min={1}
                max={42}
                value={pregnancyWeek}
                onChange={(e) => setPregnancyWeek(e.target.value)}
              />
            </label>
            <label>
              Trạng thái điều trị *
              <select
                value={treatmentStatus}
                onChange={(e) => {
                  const next = e.target.value as 'active' | 'discharged';
                  setTreatmentStatus(next);
                  if (next === 'discharged') {
                    setDischargeDate((prev) => prev || frames[frames.length - 1]?.day || admitDate);
                  } else {
                    setDischargeDate('');
                  }
                }}
              >
                <option value="active">
                  Đang điều trị (cho phép thử kê / sửa đơn thuốc &amp; khôi phục ca)
                </option>
                <option value="discharged">
                  Đã ra viện (khóa đơn thuốc gốc, chỉ xem hoặc thực hành theo mốc)
                </option>
              </select>
            </label>
            <label>
              Ngày vào viện *
              <input
                type="date"
                value={admitDate}
                onChange={(e) => setAdmitDate(e.target.value)}
                required
              />
            </label>
            {treatmentStatus === 'discharged' ? (
              <label>
                Ngày ra viện *
                <input
                  type="date"
                  min={admitDate}
                  value={dischargeDate}
                  onChange={(e) => setDischargeDate(e.target.value)}
                  required
                />
              </label>
            ) : (
              <label>
                Ngày ra viện
                <input
                  type="text"
                  value="Chưa ra viện (đang điều trị)"
                  disabled
                  readOnly
                />
              </label>
            )}
            <label>
              Chỉ số theo dõi chính (biểu đồ LIS)
              <input
                placeholder="VD: INR, CRP, HbA1c, Cân nặng..."
                value={focusMetric}
                onChange={(e) => setFocusMetric(e.target.value)}
              />
            </label>
            <label>
              Đơn vị chỉ số theo dõi chính
              <input
                placeholder="VD: lần, mg/L, %, kg..."
                value={focusUnit}
                onChange={(e) => setFocusUnit(e.target.value)}
              />
            </label>
          </div>

          <label>
            Chẩn đoán (ngăn cách bệnh chính và mắc kèm bằng |) *
            <input
              placeholder="I48 • Rung nhĩ|I10 • Tăng huyết áp"
              value={dx}
              onChange={(e) => setDx(e.target.value)}
              required
            />
          </label>
          <label>
            Dị ứng thuốc (ngăn cách bằng dấu phẩy)
            <input
              placeholder="Amoxicillin, Ibuprofen"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
            />
          </label>
          <label>
            Lý do vào viện / diễn biến ban đầu
            <textarea rows={2} value={story} onChange={(e) => setStory(e.target.value)} />
          </label>
          <div className="tw">
            <label>
              Tiền sử bệnh
              <textarea rows={2} value={history} onChange={(e) => setHistory(e.target.value)} />
            </label>
            <label>
              Thuốc trước nhập viện
              <textarea rows={2} value={priorMeds} onChange={(e) => setPriorMeds(e.target.value)} />
            </label>
          </div>
          <label>
            Điểm cần đối chiếu lâm sàng
            <input value={clinicalTip} onChange={(e) => setClinicalTip(e.target.value)} />
          </label>

          {/* PART 2 */}
          <h3 className="split">2. Diễn biến theo nhiều ngày ({frames.length} mốc)</h3>
          <div className="between wrap">
            <div className="row wrap" style={{ gap: 6 }}>
              {frames.map((f, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`compact ${idx === activeFrameIdx ? 'primary' : ''}`}
                  onClick={() => setActiveFrameIdx(idx)}
                >
                  Mốc {idx + 1} · {formatDate(f.day).slice(0, 5)}
                </button>
              ))}
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <button type="button" className="compact" onClick={cloneCurrentFrame}>
                Nhân bản mốc (+1 ngày)
              </button>
              <button type="button" className="compact" onClick={addNewFrame}>
                <Icon id={10} size={14} /> Thêm mốc mới
              </button>
              {frames.length > 1 && (
                <button
                  type="button"
                  className="compact danger-btn"
                  onClick={removeCurrentFrame}
                >
                  Xóa mốc này
                </button>
              )}
            </div>
          </div>

          {activeFrame && (
            <div
              className="stack"
              style={{
                background: '#f7faf9',
                border: '1px solid var(--line)',
                borderRadius: 10,
                padding: 14,
              }}
            >
              <div className="filters">
                <label>
                  Ngày mốc {activeFrameIdx + 1} *
                  <input
                    type="date"
                    value={activeFrame.day}
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, day: e.target.value }))
                    }
                    required
                  />
                </label>
                <label>
                  Giờ lấy mẫu
                  <input
                    value={activeFrame.sampleTime}
                    placeholder="06:00"
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, sampleTime: e.target.value }))
                    }
                  />
                </label>
                <label>
                  Giờ trả kết quả LIS
                  <input
                    value={activeFrame.reportedTime}
                    placeholder="06:45"
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, reportedTime: e.target.value }))
                    }
                  />
                </label>
                <label>
                  Giờ khám
                  <input
                    value={activeFrame.visitTime}
                    placeholder="07:00"
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, visitTime: e.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="filters" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
                {['HA tâm thu', 'HA tâm trương', 'Nhịp tim', 'SpO₂ (%)', 'Nhiệt độ (°C)'].map(
                  (lbl, idx) => (
                    <label key={lbl}>
                      {lbl}
                      <input
                        type="number"
                        step="any"
                        value={activeFrame.vital[idx]}
                        onChange={(e) =>
                          updateActiveFrame((prev) => {
                            const nextV = [...prev.vital];
                            nextV[idx] = e.target.value;
                            return { ...prev, vital: nextV };
                          })
                        }
                      />
                    </label>
                  )
                )}
              </div>

              <div className="filters">
                {TESTS.slice(0, 6).map((t, idx) => (
                  <label key={t}>
                    {t} ({UNITS[idx]})
                    <input
                      type="number"
                      step="any"
                      value={activeFrame.labs[idx]}
                      onChange={(e) =>
                        updateActiveFrame((prev) => {
                          const nextL = [...prev.labs];
                          nextL[idx] = e.target.value;
                          return { ...prev, labs: nextL };
                        })
                      }
                    />
                  </label>
                ))}
                <label>
                  <span className="green">
                    {focusMetric || 'Chỉ số chính'} ({focusUnit || '—'})
                  </span>
                  <input
                    type="number"
                    step="any"
                    placeholder="VD: 1.7"
                    value={activeFrame.focusValue}
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, focusValue: e.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="tw">
                <label>
                  Diễn biến lâm sàng tại mốc này
                  <textarea
                    rows={2}
                    value={activeFrame.evalText}
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, evalText: e.target.value }))
                    }
                  />
                </label>
                <label>
                  Y lệnh &amp; kế hoạch xử trí
                  <textarea
                    rows={2}
                    value={activeFrame.plan}
                    onChange={(e) =>
                      updateActiveFrame((prev) => ({ ...prev, plan: e.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="between">
                <b style={{ fontSize: 13 }}>Đơn thuốc tại mốc {activeFrameIdx + 1}</b>
                <button
                  type="button"
                  className="compact"
                  onClick={() =>
                    updateActiveFrame((prev) => ({ ...prev, meds: [...prev.meds, emptyMed()] }))
                  }
                >
                  <Icon id={10} size={14} /> Thêm thuốc
                </button>
              </div>
              <div className="stack" style={{ gap: 8 }}>
                {activeFrame.meds.map((m, mIdx) => (
                  <div key={mIdx} className="row wrap" style={{ alignItems: 'center' }}>
                    <input
                      list="pm-drugs"
                      style={{ flex: '1.3 1 150px' }}
                      placeholder="Hoạt chất"
                      value={m.drug}
                      onChange={(e) =>
                        updateActiveFrame((prev) => ({
                          ...prev,
                          meds: prev.meds.map((row, i) =>
                            i === mIdx ? { ...row, drug: e.target.value } : row
                          ),
                        }))
                      }
                    />
                    <input
                      style={{ flex: '1 1 110px' }}
                      placeholder="Liều (2 mg)"
                      value={m.dose}
                      onChange={(e) =>
                        updateActiveFrame((prev) => ({
                          ...prev,
                          meds: prev.meds.map((row, i) =>
                            i === mIdx ? { ...row, dose: e.target.value } : row
                          ),
                        }))
                      }
                    />
                    <select
                      style={{ flex: '1 1 120px' }}
                      value={m.route}
                      onChange={(e) =>
                        updateActiveFrame((prev) => ({
                          ...prev,
                          meds: prev.meds.map((row, i) =>
                            i === mIdx ? { ...row, route: e.target.value } : row
                          ),
                        }))
                      }
                    >
                      {ROUTES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <input
                      style={{ flex: '1.2 1 130px' }}
                      placeholder="Cách dùng"
                      value={m.freq}
                      onChange={(e) =>
                        updateActiveFrame((prev) => ({
                          ...prev,
                          meds: prev.meds.map((row, i) =>
                            i === mIdx ? { ...row, freq: e.target.value } : row
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="link danger"
                      aria-label="Xóa thuốc"
                      onClick={() =>
                        updateActiveFrame((prev) => ({
                          ...prev,
                          meds: prev.meds.filter((_, i) => i !== mIdx),
                        }))
                      }
                    >
                      <Icon id={19} size={16} />
                    </button>
                  </div>
                ))}
              </div>

              <label>
                Thuốc ngừng tại mốc này (ngăn cách bằng dấu phẩy)
                <input
                  placeholder="VD: Aspirin, Ibuprofen"
                  value={activeFrame.stoppedMedsText}
                  onChange={(e) =>
                    updateActiveFrame((prev) => ({ ...prev, stoppedMedsText: e.target.value }))
                  }
                />
              </label>
            </div>
          )}

          {/* PART 3: PACS */}
          <h3 className="split">3. Hình ảnh PACS (tải ảnh thật lên Supabase Storage)</h3>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              style={{ width: 'auto' }}
              checked={hasPacs}
              onChange={(e) => setHasPacs(e.target.checked)}
            />
            Ca bệnh có phim PACS
          </label>

          {hasPacs && (
            <div className="tw">
              <div className="stack" style={{ gap: 10 }}>
                <label>
                  Tải ảnh phim từ máy (JPG / PNG / WEBP, tối đa 5 MB)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingPacs}
                    onChange={handlePacsFileChange}
                  />
                </label>
                <label>
                  Hoặc dán đường dẫn ảnh PACS
                  <input
                    placeholder="https://... (để trống nếu dùng sơ đồ minh họa)"
                    value={pacsImageUrl}
                    onChange={(e) => setPacsImageUrl(e.target.value)}
                  />
                </label>
                {pacsImageUrl && (
                  <div className="row wrap">
                    <button
                      type="button"
                      className="compact danger-btn"
                      onClick={() => setPacsImageUrl('')}
                    >
                      Gỡ ảnh đã tải
                    </button>
                  </div>
                )}
                <label>
                  Kết quả đọc phim
                  <textarea
                    rows={3}
                    placeholder="VD: Đám mờ thùy dưới phổi trái..."
                    value={pacsFinding}
                    onChange={(e) => setPacsFinding(e.target.value)}
                  />
                </label>
              </div>

              <div
                style={{
                  background: '#10212b',
                  borderRadius: 10,
                  minHeight: 190,
                  display: 'grid',
                  placeItems: 'center',
                  padding: 10,
                  color: '#bdd0d6',
                  fontSize: 13,
                }}
              >
                {uploadingPacs ? (
                  'Đang tải ảnh lên Supabase Storage...'
                ) : pacsImageUrl ? (
                  <img
                    src={pacsImageUrl}
                    alt="Xem trước ảnh PACS"
                    style={{ maxWidth: '100%', maxHeight: 220, objectFit: 'contain' }}
                  />
                ) : (
                  'Chưa tải ảnh riêng — hệ thống sẽ hiển thị sơ đồ X-quang minh họa.'
                )}
              </div>
            </div>
          )}

          {/* PART 4: Exercise */}
          <h3 className="split">4. Đề bài &amp; đáp án gợi ý đi kèm</h3>
          <div className="filters" style={{ gridTemplateColumns: '1.5fr 1fr 1fr' }}>
            <label>
              Tiêu đề bài tập
              <input
                placeholder="VD: Đánh giá phác đồ hạ áp"
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
              />
            </label>
            <label>
              Thuốc kiểm thử CDSS
              <input
                list="pm-drugs"
                placeholder="VD: Ibuprofen"
                value={exDemoDrug}
                onChange={(e) => setExDemoDrug(e.target.value)}
              />
            </label>
            <label>
              Ghi chú nguồn tham khảo
              <input
                placeholder="VD: Bảng 3.10 / DailyMed"
                value={exSourceNote}
                onChange={(e) => setExSourceNote(e.target.value)}
              />
            </label>
          </div>
          <label>
            Câu hỏi / yêu cầu thực hành
            <textarea
              rows={2}
              placeholder="Mô tả yêu cầu bài tập cho sinh viên..."
              value={exPrompt}
              onChange={(e) => setExPrompt(e.target.value)}
            />
          </label>
          <label>
            Đáp án / gợi ý chấm điểm (chỉ hiện cho giảng viên và SV sau khi nộp)
            <textarea
              rows={3}
              placeholder="Ghi đáp án tham khảo..."
              value={exHint}
              onChange={(e) => setExHint(e.target.value)}
            />
          </label>

          <button type="submit" className="primary" disabled={busy || uploadingPacs}>
            {busy
              ? 'Đang lưu...'
              : editingCode
              ? 'Lưu toàn bộ thay đổi bệnh án'
              : 'Tạo bệnh án & bài tập'}
          </button>
        </form>
      </ModalDialog>
    </>
  );
};
