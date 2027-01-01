import React, { useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { ModalDialog } from '../../components/ModalDialog';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { LEVELS, MODES, ROUTES } from '../../lib/constants';
import { CdssEvaluationResult, DrugStockItem, EffectivePatientState } from '../../types';

export const OrderModal: React.FC = () => {
  const {
    patientState,
    pharmacyMeta,
    orderModal,
    closeOrderModal,
    setPatientStateDirect,
    toast,
  } = useApp();

  const [drug, setDrug] = useState('');
  const [dose, setDose] = useState('');
  const [route, setRoute] = useState('Uống');
  const [freq, setFreq] = useState('');
  const [stockIndex, setStockIndex] = useState<number | null>(null);
  const [chosenLabel, setChosenLabel] = useState('');

  // Stock quick picker
  const [sq, setSq] = useState('');
  const [warehouse, setWarehouse] = useState('Cả hai kho');
  const [stockItems, setStockItems] = useState<DrugStockItem[]>([]);
  const [stockTotal, setStockTotal] = useState(0);

  // CDSS result alert step
  const [evalResult, setEvalResult] = useState<CdssEvaluationResult | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!orderModal.open) {
      setEvalResult(null);
      setOverrideReason('');
      return;
    }
    const init = orderModal.initialMed;
    setDrug(orderModal.presetDrug || init?.[0] || '');
    setDose(init?.[1] || '');
    setRoute(init?.[2] || 'Uống');
    setFreq(init?.[3] || '');
    setStockIndex(orderModal.presetStockIndex ?? init?.[5] ?? null);
    setChosenLabel(
      orderModal.presetStockIndex != null ? `Đã chọn dòng kho #${orderModal.presetStockIndex}` : ''
    );
    setEvalResult(null);
    setOverrideReason('');
  }, [orderModal]);

  useEffect(() => {
    if (!orderModal.open) return;
    const qs = new URLSearchParams({ limit: '5', page: '0', warehouse });
    if (sq.trim()) qs.set('q', sq.trim());
    apiRequest<{ total: number; items: DrugStockItem[] }>(`/api/pharmacy/stock?${qs}`)
      .then((res) => {
        setStockItems(res.items);
        setStockTotal(res.total);
      })
      .catch(() => {});
  }, [orderModal.open, sq, warehouse]);

  if (!patientState) return null;
  const { patient, effective } = patientState;

  const isReviewMode = evalResult != null && !drug && !dose;

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drug.trim() || !dose.trim() || !freq.trim()) {
      toast('Vui lòng nhập đầy đủ hoạt chất, liều và cách dùng.', 's1');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest<CdssEvaluationResult>('/api/cdss/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          patientCode: patient.code,
          candidateMed: { drug: drug.trim(), dose: dose.trim(), route, freq: freq.trim(), stockIndex },
          editIndex: orderModal.editIndex,
        }),
      });

      if (!result.hits.some((h) => h.rule.mode > 0)) {
        // No warning/block -> commit immediately
        const committed = await apiRequest<{
          saved: boolean;
          infoMessages: string[];
          patientState: EffectivePatientState;
        }>('/api/cdss/commit', {
          method: 'POST',
          body: JSON.stringify({
            patientCode: patient.code,
            candidateMed: {
              drug: drug.trim(),
              dose: dose.trim(),
              route,
              freq: freq.trim(),
              stockIndex,
            },
            editIndex: orderModal.editIndex,
            decision: 'accept',
            reason: '',
          }),
        });
        setPatientStateDirect(committed.patientState);
        closeOrderModal();
        toast(
          committed.infoMessages.length
            ? `Đã lưu y lệnh. Thông tin: ${committed.infoMessages.join(' · ')}`
            : 'Đã lưu y lệnh.',
          committed.infoMessages.length ? 's0' : ''
        );
      } else {
        setEvalResult(result);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Lỗi kiểm tra CDSS.', 's2');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitDecision = async (decision: 'accept' | 'override') => {
    if (!evalResult) return;
    if (decision === 'override' && evalResult.hasWarning && !overrideReason.trim()) {
      toast('Cần ghi lý do khi tiếp tục bất chấp cảnh báo.', 's1');
      return;
    }
    setBusy(true);
    try {
      const committed = await apiRequest<{
        saved: boolean;
        infoMessages: string[];
        patientState: EffectivePatientState;
      }>('/api/cdss/commit', {
        method: 'POST',
        body: JSON.stringify({
          patientCode: patient.code,
          candidateMed: isReviewMode
            ? null
            : { drug: drug.trim(), dose: dose.trim(), route, freq: freq.trim(), stockIndex },
          editIndex: orderModal.editIndex,
          decision,
          reason: overrideReason.trim(),
        }),
      });
      setPatientStateDirect(committed.patientState);
      closeOrderModal();
      toast(
        committed.saved
          ? 'Đã lưu y lệnh và ghi nhận lý do vượt cảnh báo.'
          : 'Đã ghi nhận phản hồi. Không lưu thay đổi y lệnh.'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể lưu phản hồi CDSS.', 's2');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={orderModal.open}
      title={
        evalResult
          ? `CDSS · ${evalResult.hits.length} cảnh báo`
          : orderModal.editIndex != null
          ? 'Sửa y lệnh'
          : 'Kê đơn thuốc'
      }
      onClose={closeOrderModal}
    >
      {!evalResult ? (
        <form className="stack" onSubmit={handleEvaluate}>
          <small>
            {patient.name} · {patient.code} · {effective.dx}
          </small>

          <details>
            <summary className="green" style={{ cursor: 'pointer', fontWeight: 600 }}>
              Chọn thuốc từ kho nội trú hoặc nhà thuốc
            </summary>
            <div className="stack" style={{ marginTop: 10 }}>
              <div className="tw">
                <input
                  type="search"
                  placeholder="Mã DV, tên thuốc hoặc hoạt chất"
                  value={sq}
                  onChange={(e) => setSq(e.target.value)}
                />
                <select value={warehouse} onChange={(e) => setWarehouse(e.target.value)}>
                  <option>Cả hai kho</option>
                  <option>Nội trú</option>
                  <option>Nhà thuốc</option>
                </select>
              </div>
              <small>{stockTotal} dòng tìm thấy (hiển thị tối đa 5 dòng đầu)</small>
              <DataTable
                caption="Kết quả chọn thuốc nhanh"
                headers={['Kho / Mã', 'Tên / Hàm lượng', 'Hoạt chất', '']}
              >
                {stockItems.map((item) => (
                  <tr key={item.stockIndex}>
                    <td>
                      <span className={`pill ${item.warehouse === 'Nội trú' ? '' : 's0'}`}>
                        {item.warehouse}
                      </span>
                      <small>{item.serviceCode}</small>
                    </td>
                    <td>
                      <b>{item.brandName}</b>
                      <small>{item.strength || '—'}</small>
                    </td>
                    <td>{item.activeIngredient || <span className="pill s1">Thiếu</span>}</td>
                    <td>
                      {item.activeIngredient && (
                        <button
                          type="button"
                          className="compact"
                          onClick={() => {
                            setDrug(item.activeIngredient);
                            setStockIndex(item.stockIndex);
                            setChosenLabel(
                              `${item.warehouse} · ${item.serviceCode} · ${item.brandName} ${item.strength}`
                            );
                          }}
                        >
                          Chọn
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          </details>

          {chosenLabel && <small className="green">Đã chọn: {chosenLabel}</small>}

          <label>
            Hoạt chất
            <input
              list="emr-drug-list"
              placeholder="Gõ tên hoặc chọn hoạt chất"
              value={drug}
              onChange={(e) => {
                setDrug(e.target.value);
                setStockIndex(null);
                setChosenLabel('');
              }}
              required
              autoComplete="off"
            />
            <datalist id="emr-drug-list">
              {(pharmacyMeta?.activeIngredients || []).map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>

          <div className="tw">
            <label>
              Liều mỗi lần và đơn vị
              <input
                placeholder="Ví dụ: 500 mg / 1 viên"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                required
              />
            </label>
            <label>
              Đường dùng
              <select value={route} onChange={(e) => setRoute(e.target.value)}>
                {ROUTES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Tần suất, thời điểm và thời gian dùng
            <input
              placeholder="Ví dụ: 2 lần/ngày, sau ăn"
              value={freq}
              onChange={(e) => setFreq(e.target.value)}
              required
            />
          </label>

          <div className="note">
            CDSS kiểm tra hoạt chất, bệnh mắc kèm, xét nghiệm và dị ứng tại Backend khi xác
            nhận. Sinh viên tự đối chiếu liều, đường dùng và các thành phần phối hợp.
          </div>

          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Đang kiểm tra CDSS...' : 'Kiểm tra CDSS và lưu'}
          </button>
        </form>
      ) : (
        <div className="stack">
          <b>
            {patient.name} · {evalResult.orderSummary}
          </b>
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
              Dữ liệu dùng để kiểm tra
            </summary>
            <small style={{ marginTop: 6 }}>{evalResult.contextSnapshot}</small>
          </details>

          <div>
            {evalResult.hits.map((hit, idx) => (
              <div key={idx} className={`alert s${hit.rule.level}`}>
                <b>
                  {MODES[hit.rule.mode]} · Mức {LEVELS[hit.rule.level].toLowerCase()} ·{' '}
                  {hit.rule.drug}
                </b>
                <p style={{ marginTop: 4 }}>{hit.rule.note}</p>
                <small style={{ marginTop: 4 }}>{hit.description}</small>
              </div>
            ))}
          </div>

          {!evalResult.blocked && (
            <label>
              Lý do nếu tiếp tục bất chấp cảnh báo
              <textarea
                rows={3}
                placeholder="Ghi nhận xét và căn cứ lâm sàng..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            </label>
          )}

          <div className="row end wrap">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => handleCommitDecision('accept')}
            >
              {evalResult.blocked ? 'Đóng · Đã chặn' : 'Chấp nhận · Hủy y lệnh mới'}
            </button>
            {!evalResult.blocked && (
              <button
                type="button"
                className="danger-btn"
                disabled={busy}
                onClick={() => handleCommitDecision('override')}
              >
                Vẫn kê đơn
              </button>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
};
