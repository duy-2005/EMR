import React, { useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { DrugStockItem } from '../../types';

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const { patientState, pharmacyMeta, openOrderModal } = useApp();

  const [q, setQ] = useState('');
  const [warehouse, setWarehouse] = useState('Cả hai kho');
  const [category, setCategory] = useState('Mọi phân loại');
  const [flag, setFlag] = useState<'all' | 'missing_active' | 'duplicate_code'>('all');
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<DrugStockItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    const qs = new URLSearchParams({
      page: String(page),
      limit: '20',
      warehouse,
      category,
      flag,
    });
    if (q.trim()) qs.set('q', q.trim());
    apiRequest<{ total: number; totalPages: number; items: DrugStockItem[] }>(
      `/api/pharmacy/stock?${qs}`
    )
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch(() => {});
  }, [q, warehouse, category, flag, page]);

  const canOrder =
    user?.role !== 'pharmacist' &&
    patientState != null &&
    !patientState.effective.dischargeDate;

  const stats = pharmacyMeta?.stats;

  return (
    <>
      <h1>Kho thuốc</h1>

      <div className="row wrap">
        <span className="pill">Nội trú · {stats?.inpatientCount.toLocaleString('vi-VN') ?? '—'}</span>
        <span className="pill s0">
          Nhà thuốc · {stats?.retailCount.toLocaleString('vi-VN') ?? '—'}
        </span>
        <span className="pill">
          {stats?.distinctCodesCount.toLocaleString('vi-VN') ?? '—'} mã DV phân biệt
        </span>
        <span className="pill s1">
          {stats?.missingActiveCount ?? '—'} dòng thiếu hoạt chất
        </span>
      </div>

      <div className="note">
        Danh mục ngày 11/09/2025 · Giữ riêng từng dòng theo kho. Không thể hiện số lượng tồn.
      </div>

      <section className="card">
        <div className="pad stack">
          <div className="tw">
            <input
              type="search"
              placeholder="Mã DV, tên thuốc hoặc hoạt chất"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
            <select
              value={warehouse}
              onChange={(e) => {
                setWarehouse(e.target.value);
                setPage(0);
              }}
            >
              <option>Cả hai kho</option>
              <option>Nội trú</option>
              <option>Nhà thuốc</option>
            </select>
          </div>
          <div className="tw">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(0);
              }}
            >
              <option>Mọi phân loại</option>
              {(pharmacyMeta?.categories || []).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              value={flag}
              onChange={(e) => {
                setFlag(e.target.value as 'all' | 'missing_active' | 'duplicate_code');
                setPage(0);
              }}
            >
              <option value="all">Tất cả bản ghi</option>
              <option value="missing_active">Thiếu hoạt chất</option>
              <option value="duplicate_code">Mã lặp trong kho</option>
            </select>
          </div>

          <div className="between wrap">
            <b>
              {total.toLocaleString('vi-VN')} dòng · Trang {page + 1} / {totalPages}
            </b>
            <div className="row">
              {page > 0 && (
                <button type="button" className="compact" onClick={() => setPage(page - 1)}>
                  Trước
                </button>
              )}
              {page + 1 < totalPages && (
                <button type="button" className="compact" onClick={() => setPage(page + 1)}>
                  Sau
                </button>
              )}
            </div>
          </div>
        </div>

        <DataTable
          caption="Danh mục kho thuốc"
          headers={['Kho / Mã DV', 'Tên thuốc / Hàm lượng', 'Hoạt chất', 'Phân loại / Quy cách', '']}
          minWidth={840}
        >
          {items.map((item) => {
            const orderable =
              canOrder &&
              item.activeIngredient &&
              !/^(0|túi thở|nước khoáng)$/i.test(item.activeIngredient);
            return (
              <tr key={item.stockIndex}>
                <td>
                  <span className={`pill ${item.warehouse === 'Nội trú' ? '' : 's0'}`}>
                    {item.warehouse}
                  </span>
                  <small>
                    {item.serviceCode}
                    {item.duplicateInWarehouse ? ' · Mã lặp' : ''}
                  </small>
                </td>
                <td>
                  <b>{item.brandName}</b>
                  <small>{item.strength || '—'}</small>
                </td>
                <td>{item.activeIngredient || <span className="pill s1">Thiếu hoạt chất</span>}</td>
                <td>
                  {item.category}
                  <small>{item.packaging || '—'}</small>
                </td>
                <td>
                  {orderable ? (
                    <button
                      type="button"
                      className="compact"
                      onClick={() =>
                        openOrderModal({
                          presetDrug: item.activeIngredient,
                          presetStockIndex: item.stockIndex,
                        })
                      }
                    >
                      Kê đơn
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>
    </>
  );
};
