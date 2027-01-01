import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { formatDate, ROUTES, TESTS, UNITS } from '../../lib/constants';
import { EffectivePatientState, MedTuple, PatientListItem } from '../../types';

interface MedDraft {
  drug: string;
  dose: string;
  route: string;
  freq: string;
}

const emptyMed = (): MedDraft => ({ drug: '', dose: '', route: 'Uống', freq: '' });

export const PatientManagerPage: React.FC = () => {
  const { patientsList, refreshPatientsList, refreshPatient, setPatientCode, pharmacyMeta, toast } =
    useApp();
  const navigate = useNavigate();

  const [q, setQ] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form fields
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [sex, setSex] = useState<'Nam' | 'Nữ'>('Nam');
  const [age, setAge] = useState('50');
  const [weight, setWeight] = useState('60');
  const [height, setHeight] = useState('165');
  const [ward, setWard] = useState('Nội tổng hợp');
  const [pregnancyWeek, setPregnancyWeek] = useState('');
  const [admitDate, setAdmitDate] = useState(new Date().toISOString().slice(0, 10));
  const [dischargeDate, setDischargeDate] = useState('');
  const [allergies, setAllergies] = useState('');
  const [dx, setDx] = useState('');
  const [story, setStory] = useState('');
  const [history, setHistory] = useState('');
  const [priorMeds, setPriorMeds] = useState('');
  const [clinicalTip, setClinicalTip] = useState('');
  const [vital, setVital] = useState(['120', '80', '76', '98', '36.7']);
  const [labs, setLabs] = useState(['4.2', '80', '5.2', '138', '1.2', '']);
  const [meds, setMeds] = useState<MedDraft[]>([]);

  // Exercise fields
  const [exTitle, setExTitle] = useState('');
  const [exPrompt, setExPrompt] = useState('');
  const [exHint, setExHint] = useState('');
  const [exDemoDrug, setExDemoDrug] = useState('');

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return patientsList;
    return patientsList.filter((p) =>
      `${p.code} ${p.name} ${p.ward} ${p.dx}`.toLowerCase().includes(query)
    );
  }, [patientsList, q]);

  const openCreate = () => {
    setEditingCode(null);
    setCode('');
    setName('');
    setSex('Nam');
    setAge('55');
    setWeight('60');
    setHeight('165');
    setWard('Nội tim mạch');
    setPregnancyWeek('');
    setAdmitDate(new Date().toISOString().slice(0, 10));
    setDischargeDate('');
    setAllergies('');
    setDx('');
    setStory('');
    setHistory('');
    setPriorMeds('');
    setClinicalTip('');
    setVital(['120', '80', '76', '98', '36.7']);
    setLabs(['4.2', '80', '5.2', '138', '1.2', '']);
    setMeds([emptyMed()]);
    setExTitle('');
    setExPrompt('');
    setExHint('');
    setExDemoDrug('');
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
      setAdmitDate(p.admitDate);
      setDischargeDate(p.dischargeDate || '');
      setAllergies(p.allergies || '');
      setDx(p.dx);
      setStory(p.story || '');
      setHistory(p.history || '');
      setPriorMeds(p.priorMeds || '');
      setClinicalTip(p.clinicalTip || '');
      setVital(
        p.defaultVital.length === 5
          ? p.defaultVital.map((v) => String(v))
          : ['120', '80', '76', '98', '36.7']
      );
      setLabs(
        p.defaultLabs.slice(0, 6).map((v) => (v == null ? '' : String(v)))
      );
      setMeds(
        p.defaultMeds.map((m) => ({
          drug: m[0] || '',
          dose: m[1] || '',
          route: m[2] || 'Uống',
          freq: m[3] || '',
        }))
      );
      setExTitle(exRes.exercise.title || '');
      setExPrompt(exRes.exercise.prompt || '');
      setExHint(exRes.exercise.selfAssessmentHint || '');
      setExDemoDrug(exRes.exercise.demoDrug || '');
      setModalOpen(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không tải được ca bệnh.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const cleanedMeds: MedTuple[] = meds
        .filter((m) => m.drug.trim())
        .map((m) => [m.drug.trim(), m.dose.trim(), m.route.trim() || 'Uống', m.freq.trim()]);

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
        dischargeDate: dischargeDate.trim() || null,
        allergies: allergies.trim(),
        dx: dx.trim(),
        story: story.trim(),
        history: history.trim(),
        priorMeds: priorMeds.trim(),
        clinicalTip: clinicalTip.trim(),
        defaultVital: vital.map((v) => Number(v) || 0),
        defaultLabs: labs.map((v) => (v.trim() === '' ? null : Number(v))),
        defaultMeds: cleanedMeds,
        exercise:
          exTitle.trim() && exPrompt.trim()
            ? {
                title: exTitle.trim(),
                prompt: exPrompt.trim(),
                selfAssessmentHint: exHint.trim(),
                demoDrug: exDemoDrug.trim() || null,
              }
            : undefined,
      };

      if (editingCode) {
        await apiRequest(`/api/patients/${editingCode}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast(`Đã cập nhật bệnh án ${editingCode}.`);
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
        Mọi bệnh nhân bạn thêm/sửa ở đây sẽ được lưu thẳng vào cơ sở dữ liệu (Supabase khi
        chạy <code>DATA_MODE=supabase</code>) và tự động tạo kèm bài tập tương ứng cho sinh
        viên.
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
          <span className="pill">{filtered.length} / {patientsList.length} bệnh án</span>
        </div>

        <DataTable
          caption="Quản lý danh sách bệnh án"
          headers={['Mã BA', 'Người bệnh', 'Khoa', 'Chẩn đoán chính', 'Trạng thái', 'Thao tác']}
          minWidth={820}
        >
          {filtered.map((item) => (
            <tr key={item.code}>
              <td>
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
        title={editingCode ? `Chỉnh sửa bệnh án ${editingCode}` : 'Thêm bệnh nhân & bài tập mới'}
        onClose={() => setModalOpen(false)}
        width="min(860px, 96vw)"
      >
        <form className="stack" onSubmit={handleSave}>
          <h3>1. Thông tin bệnh nhân &amp; chẩn đoán</h3>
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
              Ngày vào viện *
              <input
                type="date"
                value={admitDate}
                onChange={(e) => setAdmitDate(e.target.value)}
                required
              />
            </label>
            <label>
              Ngày ra viện (trống = đang điều trị)
              <input
                type="date"
                value={dischargeDate}
                onChange={(e) => setDischargeDate(e.target.value)}
              />
            </label>
          </div>

          <label>
            Chẩn đoán (ngăn cách bệnh chính và mắc kèm bằng |) *
            <input
              placeholder="I10 • Tăng huyết áp|E11 • Đái tháo đường típ 2"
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

          <h3 className="split">2. Sinh hiệu, xét nghiệm &amp; đơn thuốc ban đầu</h3>
          <div className="filters" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
            {['HA tâm thu', 'HA tâm trương', 'Nhịp tim', 'SpO₂ (%)', 'Nhiệt độ (°C)'].map(
              (lbl, idx) => (
                <label key={lbl}>
                  {lbl}
                  <input
                    type="number"
                    step="any"
                    value={vital[idx]}
                    onChange={(e) => {
                      const next = [...vital];
                      next[idx] = e.target.value;
                      setVital(next);
                    }}
                  />
                </label>
              )
            )}
          </div>
          <div className="filters" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            {TESTS.slice(0, 6).map((t, idx) => (
              <label key={t}>
                {t} ({UNITS[idx]})
                <input
                  type="number"
                  step="any"
                  value={labs[idx]}
                  onChange={(e) => {
                    const next = [...labs];
                    next[idx] = e.target.value;
                    setLabs(next);
                  }}
                />
              </label>
            ))}
          </div>

          <div className="between">
            <b style={{ fontSize: 13 }}>Thuốc đang dùng</b>
            <button
              type="button"
              className="compact"
              onClick={() => setMeds((prev) => [...prev, emptyMed()])}
            >
              <Icon id={10} size={14} /> Thêm thuốc
            </button>
          </div>
          <datalist id="pm-drugs">
            {(pharmacyMeta?.activeIngredients || []).map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <div className="stack" style={{ gap: 8 }}>
            {meds.map((m, idx) => (
              <div key={idx} className="row wrap" style={{ alignItems: 'center' }}>
                <input
                  list="pm-drugs"
                  style={{ flex: '1.3 1 150px' }}
                  placeholder="Hoạt chất"
                  value={m.drug}
                  onChange={(e) =>
                    setMeds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, drug: e.target.value } : row))
                    )
                  }
                />
                <input
                  style={{ flex: '1 1 110px' }}
                  placeholder="Liều (5 mg)"
                  value={m.dose}
                  onChange={(e) =>
                    setMeds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, dose: e.target.value } : row))
                    )
                  }
                />
                <select
                  style={{ flex: '1 1 120px' }}
                  value={m.route}
                  onChange={(e) =>
                    setMeds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, route: e.target.value } : row))
                    )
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
                    setMeds((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, freq: e.target.value } : row))
                    )
                  }
                />
                <button
                  type="button"
                  className="link danger"
                  aria-label="Xóa thuốc"
                  onClick={() => setMeds((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Icon id={19} size={16} />
                </button>
              </div>
            ))}
          </div>

          <h3 className="split">3. Đề bài &amp; đáp án gợi ý đi kèm</h3>
          <div className="tw">
            <label>
              Tiêu đề bài tập
              <input
                placeholder="VD: Đánh giá phác đồ hạ áp ở bệnh nhân ĐTĐ"
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
              />
            </label>
            <label>
              Thuốc kiểm thử CDSS (tùy chọn)
              <input
                list="pm-drugs"
                placeholder="VD: Ibuprofen"
                value={exDemoDrug}
                onChange={(e) => setExDemoDrug(e.target.value)}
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
            Đáp án / gợi ý tự đánh giá (chỉ hiện cho giảng viên và SV sau khi nộp)
            <textarea
              rows={3}
              placeholder="Ghi đáp án tham khảo để giảng viên đối chiếu khi chấm..."
              value={exHint}
              onChange={(e) => setExHint(e.target.value)}
            />
          </label>

          <button type="submit" className="primary" disabled={busy}>
            {busy
              ? 'Đang lưu...'
              : editingCode
              ? 'Lưu thay đổi bệnh án'
              : 'Tạo bệnh án & bài tập'}
          </button>
        </form>
      </ModalDialog>
    </>
  );
};
