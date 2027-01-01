import React, { useCallback, useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, downloadCsv } from '../../lib/api';
import { LEVELS, MODES } from '../../lib/constants';
import { CdssLogItem } from '../../types';

export const CdssLogsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useApp();
  const isLecturer = user?.role === 'lecturer' || user?.role === 'admin';
  const [q, setQ] = useState('');
  const [mode, setMode] = useState('');
  const [items, setItems] = useState<CdssLogItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, byMode: [0, 0, 0], overrideCount: 0 });
  const [selected, setSelected] = useState<CdssLogItem | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (mode !== '') qs.set('mode', mode);
      const res = await apiRequest<{
        total: number;
        byMode: number[];
        overrideCount: number;
        items: CdssLogItem[];
      }>(`/api/cdss/logs${qs.toString() ? `?${qs}` : ''}`);
      setItems(res.items);
      setSummary({
        total: res.total,
        byMode: res.byMode,
        overrideCount: res.overrideCount,
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không tải được lịch sử cảnh báo.', 's2');
    }
  }, [q, mode, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async () => {
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (mode !== '') qs.set('mode', mode);
      await downloadCsv(
        `/api/cdss/logs/export.csv${qs.toString() ? `?${qs}` : ''}`,
        'HUP_CDSS.csv'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không xuất được CSV.', 's2');
    }
  };

  const handleClearLogs = async () => {
    if (
      !window.confirm(
        'Xóa toàn bộ lịch sử cảnh báo CDSS? Nên bấm "Xuất CSV" lưu trữ trước khi xóa.'
      )
    ) {
      return;
    }
    try {
      const res = await apiRequest<{ deletedCount: number }>('/api/cdss/logs', {
        method: 'DELETE',
      });
      toast(`Đã xóa ${res.deletedCount} lượt cảnh báo CDSS.`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể xóa lịch sử.', 's2');
    }
  };

  return (
    <>
      <div className="between wrap">
        <h1>Lịch sử cảnh báo CDSS</h1>
        <div className="row wrap">
          <button type="button" className="primary" onClick={handleExport}>
            <Icon id={8} size={16} /> Xuất CSV
          </button>
          {isLecturer && (
            <button type="button" className="danger-btn" onClick={handleClearLogs}>
              Xóa lịch sử cảnh báo
            </button>
          )}
        </div>
      </div>

      <section className="card">
        <div className="pad stack">
          <div className="tw">
            <input
              type="search"
              placeholder="Tìm bệnh nhân, thuốc, người chỉ định..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">Mọi mức xử lý</option>
              {MODES.map((m, i) => (
                <option key={m} value={i}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="row wrap">
            <b>{summary.total} lượt</b>
            {MODES.map((m, i) => (
              <span key={m} className={`pill s${i}`}>
                {m} {summary.byMode[i] ?? 0}
              </span>
            ))}
            <span className="muted">· Vượt cảnh báo (Từ chối): {summary.overrideCount}</span>
          </div>
        </div>

        <DataTable
          caption="Nhật ký cảnh báo CDSS"
          headers={['Thời điểm', 'Người bệnh', 'Người chỉ định', 'Quy tắc', 'Phản hồi', '']}
          minWidth={780}
        >
          {items.map((z) => (
            <tr key={z.id}>
              <td>{new Date(z.createdAt).toLocaleString('vi-VN')}</td>
              <td>
                <b>{z.patientName}</b>
                <small>{z.patientCode}</small>
              </td>
              <td>
                {z.actorName}
                <small>{z.ward}</small>
              </td>
              <td>
                <span className={`pill s${z.ruleSnapshot.level}`}>
                  {MODES[z.ruleSnapshot.mode]}
                </span>
                <small>{z.ruleSnapshot.drug}</small>
              </td>
              <td>
                {z.action}
                {z.reason && <small>Lý do: {z.reason}</small>}
              </td>
              <td>
                <button type="button" className="link" onClick={() => setSelected(z)}>
                  Chi tiết
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>

      <ModalDialog
        open={selected != null}
        title="Chi tiết cảnh báo CDSS"
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="stack">
            <small>
              {new Date(selected.createdAt).toLocaleString('vi-VN')} · {selected.patientName} ·{' '}
              {selected.patientCode} · {selected.actorName} · {selected.ward}
            </small>
            <div className="note">{selected.contextSnapshot}</div>
            <b>{selected.orderSummary}</b>
            <div className={`alert s${selected.ruleSnapshot.level}`}>
              <b>
                {MODES[selected.ruleSnapshot.mode]} · Mức{' '}
                {LEVELS[selected.ruleSnapshot.level].toLowerCase()}
              </b>
              <div>{selected.ruleSnapshot.description || selected.ruleSnapshot.drug}</div>
              <p style={{ marginTop: 4 }}>{selected.ruleSnapshot.note}</p>
            </div>
            <div>
              <b>Phản hồi:</b> {selected.action} {selected.reason && `— ${selected.reason}`}
            </div>
          </div>
        )}
      </ModalDialog>
    </>
  );
};
