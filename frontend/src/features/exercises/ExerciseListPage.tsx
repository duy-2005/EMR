import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { ExerciseListItem } from '../../types';

const STATUS_META: Record<string, { label: string; cls: string }> = {
  not_started: { label: 'Chưa làm', cls: 's0' },
  draft: { label: 'Đang nháp', cls: 's1' },
  submitted: { label: 'Đã nộp', cls: '' },
  graded: { label: 'Đã chấm', cls: '' },
};

export const ExerciseListPage: React.FC = () => {
  const { setPatientCode } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState<ExerciseListItem[]>([]);
  const [stats, setStats] = useState({ total: 25, submittedCount: 0, gradedCount: 0, draftCount: 0 });
  const [filterStatus, setFilterStatus] = useState('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    apiRequest<{
      total: number;
      submittedCount: number;
      gradedCount: number;
      draftCount: number;
      items: ExerciseListItem[];
    }>('/api/exercises')
      .then((res) => {
        setItems(res.items);
        setStats({
          total: res.total,
          submittedCount: res.submittedCount,
          gradedCount: res.gradedCount,
          draftCount: res.draftCount,
        });
      })
      .catch(() => {});
  }, []);

  const filtered = items.filter((item) => {
    if (filterStatus !== 'all' && item.status !== filterStatus) return false;
    const query = q.trim().toLowerCase();
    if (!query) return true;
    return `${item.patientCode} ${item.patientName} ${item.title} ${item.ward}`
      .toLowerCase()
      .includes(query);
  });

  const pct = stats.total ? Math.round((stats.submittedCount / stats.total) * 100) : 0;

  return (
    <>
      <h1>Tiến độ {stats.total} ca bài tập</h1>

      <div className="stats">
        <div className="card stat">
          <small>Hoàn thành (đã nộp / đã chấm)</small>
          <div>
            <strong>
              {stats.submittedCount} / {stats.total}
            </strong>{' '}
            <small>({pct}%)</small>
          </div>
          <div className="progress-track" style={{ marginTop: 10 }}>
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="card stat">
          <small>Đã được giảng viên chấm</small>
          <div>
            <strong className="green">{stats.gradedCount}</strong> <small>bài</small>
          </div>
        </div>
        <div className="card stat">
          <small>Đang lưu nháp</small>
          <div>
            <strong style={{ color: '#a85507' }}>{stats.draftCount}</strong> <small>bài</small>
          </div>
        </div>
        <div className="card stat">
          <small>Chưa bắt đầu</small>
          <div>
            <strong>{stats.total - stats.submittedCount - stats.draftCount}</strong>{' '}
            <small>bài</small>
          </div>
        </div>
      </div>

      <section className="card">
        <div className="pad tw">
          <input
            type="search"
            placeholder="Tìm mã BA, tên bệnh nhân, khoa hoặc tiêu đề bài tập..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="all">Tất cả trạng thái</option>
            <option value="not_started">Chưa làm</option>
            <option value="draft">Đang nháp</option>
            <option value="submitted">Đã nộp</option>
            <option value="graded">Đã chấm</option>
          </select>
        </div>

        <DataTable
          caption="Danh sách 25 bài tập thực hành"
          headers={['Ca', 'Bệnh nhân / Khoa', 'Bài tập', 'Trạng thái', 'Điểm', '']}
          minWidth={780}
        >
          {filtered.map((item) => {
            const st = STATUS_META[item.status] || STATUS_META.not_started;
            return (
              <tr key={item.id}>
                <td>
                  <b>{String(item.caseIndex + 1).padStart(2, '0')}</b>
                  <small>{item.patientCode}</small>
                </td>
                <td>
                  <b>{item.patientName}</b>
                  <small>{item.ward}</small>
                </td>
                <td>
                  <b>{item.title}</b>
                  {item.demoDrug && <small>Thuốc kiểm thử: {item.demoDrug}</small>}
                </td>
                <td>
                  <span className={`pill ${st.cls}`}>{st.label}</span>
                  {item.lecturerFeedback && (
                    <small style={{ marginTop: 4 }}>GV: {item.lecturerFeedback}</small>
                  )}
                </td>
                <td>{item.score != null ? <b className="green">{item.score} / 10</b> : '—'}</td>
                <td>
                  <button
                    type="button"
                    className="compact primary"
                    onClick={() => {
                      setPatientCode(item.patientCode);
                      navigate('/exercises');
                    }}
                  >
                    {item.status === 'not_started' ? 'Làm bài' : 'Mở bài'}{' '}
                    <Icon id={17} size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>
    </>
  );
};
