import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, downloadCsv } from '../../lib/api';
import { formatDate, TESTS, UNITS } from '../../lib/constants';
import { PatientListItem } from '../../types';

export const PatientListPage: React.FC = () => {
  const { user } = useAuth();
  const { setPatientCode, toast } = useApp();
  const navigate = useNavigate();

  const [q, setQ] = useState('');
  const [dxq, setDxq] = useState('');
  const [scope, setScope] = useState<'all' | 'main' | 'comorbid'>('all');
  const [mq, setMq] = useState('');
  const [state, setState] = useState<'all' | 'active' | 'discharged'>('all');
  const [admitDate, setAdmitDate] = useState('');
  const [dischargeDate, setDischargeDate] = useState('');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [weekMin, setWeekMin] = useState('');
  const [weekMax, setWeekMax] = useState('');
  const [labIndex, setLabIndex] = useState<string>('');
  const [labMin, setLabMin] = useState('');
  const [labMax, setLabMax] = useState('');

  const [items, setItems] = useState<PatientListItem[]>([]);
  const [counts, setCounts] = useState({ total: 25, activeCount: 7, dischargedCount: 18 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (dxq) params.set('dxq', dxq);
    if (scope !== 'all') params.set('scope', scope);
    if (mq) params.set('mq', mq);
    if (state !== 'all') params.set('state', state);
    if (admitDate) params.set('admitDate', admitDate);
    if (dischargeDate) params.set('dischargeDate', dischargeDate);
    if (ageMin) params.set('ageMin', ageMin);
    if (ageMax) params.set('ageMax', ageMax);
    if (weekMin) params.set('weekMin', weekMin);
    if (weekMax) params.set('weekMax', weekMax);
    if (labIndex !== '') {
      params.set('labIndex', labIndex);
      if (labMin) params.set('labMin', labMin);
      if (labMax) params.set('labMax', labMax);
    }
    return params.toString();
  }, [
    q,
    dxq,
    scope,
    mq,
    state,
    admitDate,
    dischargeDate,
    ageMin,
    ageMax,
    weekMin,
    weekMax,
    labIndex,
    labMin,
    labMax,
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = buildQueryString();
      const res = await apiRequest<{
        total: number;
        activeCount: number;
        dischargedCount: number;
        items: PatientListItem[];
      }>(`/api/patients${qs ? `?${qs}` : ''}`);
      setItems(res.items);
      setCounts({
        total: res.total,
        activeCount: res.activeCount,
        dischargedCount: res.dischargedCount,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải danh sách bệnh nhân.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    load();
  }, [load]);

  const clearFilters = () => {
    setQ('');
    setDxq('');
    setScope('all');
    setMq('');
    setState('all');
    setAdmitDate('');
    setDischargeDate('');
    setAgeMin('');
    setAgeMax('');
    setWeekMin('');
    setWeekMax('');
    setLabIndex('');
    setLabMin('');
    setLabMax('');
  };

  const handleExport = async () => {
    try {
      const qs = buildQueryString();
      await downloadCsv(`/api/patients/export.csv${qs ? `?${qs}` : ''}`, 'HUP_BenhNhan_EMR.csv');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không xuất được CSV.', 's2');
    }
  };

  const labIdxNum = labIndex !== '' ? Number(labIndex) : -1;

  return (
    <>
      <h1>Danh sách bệnh nhân</h1>

      <section className="card">
        <div className="pad stack">
          <div className="filters">
            <label>
              Tìm bệnh nhân
              <input
                type="search"
                placeholder="Tên, mã BA, khoa"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <label>
              Chẩn đoán
              <input
                type="search"
                placeholder="ICD-10 hoặc tên bệnh"
                value={dxq}
                onChange={(e) => setDxq(e.target.value)}
              />
            </label>
            <label>
              Phạm vi
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as 'all' | 'main' | 'comorbid')}
              >
                <option value="all">Chính và mắc kèm</option>
                <option value="main">Bệnh chính</option>
                <option value="comorbid">Bệnh mắc kèm</option>
              </select>
            </label>
            <label>
              Thuốc ở mốc cuối
              <input
                type="search"
                placeholder="Hoạt chất"
                value={mq}
                onChange={(e) => setMq(e.target.value)}
              />
            </label>
            <label>
              Trạng thái
              <select
                value={state}
                onChange={(e) => setState(e.target.value as 'all' | 'active' | 'discharged')}
              >
                <option value="all">Tất cả hồ sơ</option>
                <option value="active">Đang điều trị</option>
                <option value="discharged">Đã ra viện</option>
              </select>
            </label>
            <label>
              Ngày vào viện
              <input
                type="date"
                value={admitDate}
                onChange={(e) => setAdmitDate(e.target.value)}
              />
            </label>
            <label>
              Ngày ra viện
              <input
                type="date"
                value={dischargeDate}
                onChange={(e) => setDischargeDate(e.target.value)}
              />
            </label>
            <label>
              Tuổi
              <div className="row">
                <input
                  inputMode="decimal"
                  placeholder="Từ"
                  value={ageMin}
                  onChange={(e) => setAgeMin(e.target.value)}
                />
                <input
                  inputMode="decimal"
                  placeholder="Đến"
                  value={ageMax}
                  onChange={(e) => setAgeMax(e.target.value)}
                />
              </div>
            </label>
            <label>
              Tuần thai
              <div className="row">
                <input
                  inputMode="decimal"
                  placeholder="Từ"
                  value={weekMin}
                  onChange={(e) => setWeekMin(e.target.value)}
                />
                <input
                  inputMode="decimal"
                  placeholder="Đến"
                  value={weekMax}
                  onChange={(e) => setWeekMax(e.target.value)}
                />
              </div>
            </label>
          </div>

          <div className="tw note">
            <label>
              Xét nghiệm hoặc chỉ số ước tính
              <select
                value={labIndex}
                onChange={(e) => {
                  setLabIndex(e.target.value);
                  setLabMin('');
                  setLabMax('');
                }}
              >
                <option value="">Không giới hạn</option>
                {TESTS.map((t, i) => (
                  <option key={t} value={i}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            {labIdxNum >= 0 && (
              <label>
                Khoảng {TESTS[labIdxNum]} ({UNITS[labIdxNum]}) · gồm hai đầu
                <div className="row">
                  <input
                    inputMode="decimal"
                    placeholder="Từ"
                    value={labMin}
                    onChange={(e) => setLabMin(e.target.value)}
                  />
                  <input
                    inputMode="decimal"
                    placeholder="Đến"
                    value={labMax}
                    onChange={(e) => setLabMax(e.target.value)}
                  />
                </div>
              </label>
            )}
          </div>

          <div className="between wrap">
            <div className="row">
              <button type="button" className="primary" onClick={load}>
                Cập nhật
              </button>
              <button type="button" onClick={clearFilters}>
                Xóa bộ lọc
              </button>
            </div>
            <button type="button" onClick={handleExport}>
              <Icon id={8} size={16} /> Xuất CSV
            </button>
          </div>
        </div>

        <div className="pad" style={{ paddingTop: 0 }}>
          <div className="row wrap">
            <span className="pill s0">{counts.dischargedCount} đã ra viện</span>
            <span className="pill">{counts.activeCount} đang điều trị</span>
            <span className="pill">
              {items.length} / {counts.total} bệnh án
            </span>
          </div>
        </div>

        {error && <p className="pad error-text">{error}</p>}

        <DataTable
          caption="Danh sách bệnh án"
          headers={[
            'Mã BA',
            'Người bệnh',
            'Khoa',
            'Bệnh chính và bệnh mắc kèm',
            'Vào / Ra',
            ...(labIdxNum >= 0 ? [TESTS[labIdxNum]] : []),
            '',
          ]}
          minWidth={840}
        >
          {loading ? (
            <tr>
              <td colSpan={7}>Đang tải dữ liệu...</td>
            </tr>
          ) : items.length ? (
            items.map((item) => (
              <tr key={item.code}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <b>{item.code}</b>
                </td>
                <td>
                  <b>{item.name}</b>
                  <small>
                    {item.sex} · {item.age} tuổi
                    {item.pregnancyWeek ? ` · Thai ${item.pregnancyWeek} tuần` : ''}
                  </small>
                </td>
                <td>{item.ward}</td>
                <td>
                  {item.mainDx}
                  <small>{item.otherDx}</small>
                </td>
                <td>
                  {formatDate(item.admitDate)}
                  <small>{formatDate(item.dischargeDate)}</small>
                </td>
                {labIdxNum >= 0 && (
                  <td>
                    <b className="green">{item.selectedLabValue ?? '—'}</b>
                    <small>{item.selectedLabUnit}</small>
                  </td>
                )}
                <td>
                  <button
                    type="button"
                    className={user?.role === 'student' ? 'compact primary' : 'link'}
                    onClick={() => {
                      setPatientCode(item.code);
                      navigate(user?.role === 'student' ? '/overview' : '/');
                    }}
                  >
                    {user?.role === 'student' ? (
                      <>
                        Mở ca <Icon id={17} size={14} />
                      </>
                    ) : (
                      'Xem'
                    )}
                  </button>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={7} className="muted">
                Chưa có dữ liệu phù hợp.
              </td>
            </tr>
          )}
        </DataTable>
      </section>
    </>
  );
};
