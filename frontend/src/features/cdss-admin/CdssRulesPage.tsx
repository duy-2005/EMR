import React, { useCallback, useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { Icon } from '../../components/Icons';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { LEVELS, MODES, RULE_TYPES, TESTS, UNITS } from '../../lib/constants';
import { CdssCondition, CdssRule } from '../../types';

export const CdssRulesPage: React.FC = () => {
  const { user } = useAuth();
  const { pharmacyMeta, toast } = useApp();
  const isLecturer = user?.role === 'lecturer' || user?.role === 'admin';
  const [rules, setRules] = useState<CdssRule[]>([]);
  const [q, setQ] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drug, setDrug] = useState('Warfarin');
  const [mode, setMode] = useState(1);
  const [level, setLevel] = useState(1);
  const [note, setNote] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);
  const [conditions, setConditions] = useState<CdssCondition[]>([[0, 'Ibuprofen', '', '']]);

  const drugs = pharmacyMeta?.activeIngredients || ['Warfarin', 'Ibuprofen', 'Simvastatin'];

  const loadRules = useCallback(async () => {
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await apiRequest<{ items: CdssRule[] }>(`/api/cdss/rules${qs}`);
      setRules(res.items);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không tải được quy tắc CDSS.', 's2');
    }
  }, [q, toast]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const openEditor = (rule?: CdssRule, copy = false) => {
    if (rule) {
      setEditingId(copy ? null : rule.id);
      setDrug(rule.drug);
      setMode(rule.mode);
      setLevel(rule.level);
      setNote(rule.note);
      setIsEnabled(rule.isEnabled);
      setConditions(structuredClone(rule.conditions));
    } else {
      setEditingId(null);
      setDrug(drugs[0] || 'Warfarin');
      setMode(1);
      setLevel(1);
      setNote('');
      setIsEnabled(true);
      setConditions([[0, drugs[1] || drugs[0] || '', '', '']]);
    }
    setEditorOpen(true);
  };

  const toggleRule = async (id: string) => {
    try {
      await apiRequest(`/api/cdss/rules/${id}/toggle`, { method: 'PATCH' });
      await loadRules();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không cập nhật được trạng thái.', 's2');
    }
  };

  const deleteRule = async (id: string) => {
    if (!window.confirm('Xóa quy tắc này? Lịch sử cảnh báo vẫn được giữ lại.')) return;
    try {
      await apiRequest(`/api/cdss/rules/${id}`, { method: 'DELETE' });
      await loadRules();
      toast('Đã xóa quy tắc CDSS.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không xóa được quy tắc.', 's2');
    }
  };

  const saveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = { drug, mode, level, note, conditions, isEnabled };
      if (editingId) {
        await apiRequest(`/api/cdss/rules/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast('Đã cập nhật quy tắc CDSS.');
      } else {
        await apiRequest('/api/cdss/rules', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast('Đã tạo quy tắc CDSS mới.');
      }
      setEditorOpen(false);
      await loadRules();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không lưu được quy tắc.', 's2');
    }
  };

  const updateCondition = (index: number, patch: Partial<{ t: number; x: string; lo: string; hi: string }>) => {
    setConditions((prev) =>
      prev.map((c, i) => {
        if (i !== index) return c;
        const nextType = patch.t ?? c[0];
        if (patch.t !== undefined && patch.t !== c[0]) {
          return [
            nextType,
            nextType === 2 ? TESTS[0] : nextType === 0 || nextType === 5 ? drugs[0] || '' : '',
            '',
            '',
          ];
        }
        return [
          nextType,
          patch.x !== undefined ? patch.x : c[1],
          patch.lo !== undefined ? patch.lo : c[2],
          patch.hi !== undefined ? patch.hi : c[3],
        ];
      })
    );
  };

  return (
    <>
      <div className="between wrap">
        <h1>Quy tắc CDSS</h1>
        <button type="button" className="primary" onClick={() => openEditor()}>
          <Icon id={10} size={17} /> Tạo quy tắc
        </button>
      </div>

      <div className="note">
        Điều kiện khác nhóm kết hợp bằng <b>VÀ</b>. Các mã ICD-10 trong cùng quy tắc kết hợp
        bằng <b>HOẶC</b>, các xét nghiệm cũng vậy. Hệ thống luôn kiểm tra dị ứng trực tiếp và
        trùng hoạt chất.
      </div>

      <section className="card">
        <div className="pad row">
          <input
            type="search"
            placeholder="Tìm theo hoạt chất, mã bệnh, ghi chú..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button type="button" onClick={loadRules}>
            Cập nhật
          </button>
        </div>

        <DataTable
          caption="Danh sách quy tắc CDSS"
          headers={['Cấu hình', 'Xử lý', 'Trạng thái', 'Thao tác']}
          minWidth={780}
        >
          {rules.map((r) => {
            const canModify = isLecturer || (!r.seedKey && r.createdBy === user?.id);
            return (
              <tr key={r.id}>
                <td>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <b>{r.description || r.drug}</b>
                    {r.seedKey && <span className="pill s0">Quy tắc chuẩn</span>}
                  </div>
                  <small>{r.note}</small>
                </td>
                <td>
                  <span className={`pill s${r.level}`}>
                    {MODES[r.mode]} · {LEVELS[r.level]}
                  </span>
                </td>
                <td>
                  {canModify ? (
                    <button
                      type="button"
                      className="compact"
                      onClick={() => toggleRule(r.id)}
                    >
                      {r.isEnabled ? 'Đang bật' : 'Đã tắt'}
                    </button>
                  ) : (
                    <span className="pill">{r.isEnabled ? 'Đang bật (Khóa)' : 'Đã tắt'}</span>
                  )}
                </td>
                <td>
                  <div className="row wrap" style={{ gap: 4 }}>
                    {canModify && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => openEditor(r, false)}
                      >
                        Sửa
                      </button>
                    )}
                    <button
                      type="button"
                      className="link"
                      onClick={() => openEditor(r, true)}
                    >
                      Sao chép
                    </button>
                    {canModify && (
                      <button
                        type="button"
                        className="link danger"
                        onClick={() => deleteRule(r.id)}
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>

      <ModalDialog
        open={editorOpen}
        title={editingId ? 'Chỉnh sửa quy tắc CDSS' : 'Tạo quy tắc CDSS'}
        onClose={() => setEditorOpen(false)}
      >
        <form className="stack" onSubmit={saveRule}>
          <div className="tw">
            <label>
              Hoạt chất chính
              <input
                list="cdss-main-drugs"
                value={drug}
                onChange={(e) => setDrug(e.target.value)}
                required
              />
              <datalist id="cdss-main-drugs">
                {drugs.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </label>
            <label>
              Trạng thái
              <select
                value={isEnabled ? '1' : '0'}
                onChange={(e) => setIsEnabled(e.target.value === '1')}
              >
                <option value="1">Đang bật</option>
                <option value="0">Tắt / lưu nháp</option>
              </select>
            </label>
            <label>
              Mức xử lý
              <select value={mode} onChange={(e) => setMode(Number(e.target.value))}>
                {MODES.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mức nguy hiểm
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                {LEVELS.map((l, i) => (
                  <option key={l} value={i}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="between">
            <b>Điều kiện bổ sung</b>
            <button
              type="button"
              className="compact"
              onClick={() =>
                setConditions((prev) => [...prev, [0, drugs[0] || '', '', '']])
              }
            >
              <Icon id={10} size={14} /> Thêm điều kiện
            </button>
          </div>

          <div className="stack" style={{ gap: 10 }}>
            {conditions.map(([t, x, a, b], idx) => (
              <div key={idx} className="row wrap" style={{ alignItems: 'flex-start' }}>
                <select
                  style={{ flex: '1 1 160px' }}
                  value={t}
                  onChange={(e) => updateCondition(idx, { t: Number(e.target.value) })}
                >
                  {RULE_TYPES.map((rt, ri) => (
                    <option key={rt} value={ri}>
                      {rt}
                    </option>
                  ))}
                </select>

                <div style={{ flex: '2 1 240px' }} className="stack">
                  {t === 1 && (
                    <input
                      placeholder="Mã ICD-10 (VD: K25, N18.4)"
                      value={x}
                      onChange={(e) => updateCondition(idx, { x: e.target.value })}
                      required
                    />
                  )}
                  {(t === 0 || t === 5) && (
                    <input
                      list="cdss-main-drugs"
                      placeholder="Hoạt chất"
                      value={x}
                      onChange={(e) => updateCondition(idx, { x: e.target.value })}
                      required
                    />
                  )}
                  {t === 2 && (
                    <>
                      <select
                        value={x}
                        onChange={(e) => updateCondition(idx, { x: e.target.value })}
                      >
                        {TESTS.map((testName) => (
                          <option key={testName} value={testName}>
                            {testName}
                          </option>
                        ))}
                      </select>
                      <small>{UNITS[TESTS.indexOf(x as (typeof TESTS)[number])] || ''}</small>
                    </>
                  )}
                  {t >= 2 && t <= 4 && (
                    <div className="row">
                      <input
                        type="number"
                        step="any"
                        placeholder="Từ"
                        value={a}
                        onChange={(e) => updateCondition(idx, { lo: e.target.value })}
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="Đến"
                        value={b}
                        onChange={(e) => updateCondition(idx, { hi: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="link danger"
                  aria-label="Xóa điều kiện"
                  onClick={() =>
                    setConditions((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Icon id={19} size={16} />
                </button>
              </div>
            ))}
          </div>

          <label>
            Nội dung cảnh báo
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required
            />
          </label>

          <button type="submit" className="primary">
            Lưu quy tắc
          </button>
        </form>
      </ModalDialog>
    </>
  );
};
