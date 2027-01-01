import React, { useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../lib/api';
import { DrugStockItem } from '../../types';

export const DrugLookupPage: React.FC = () => {
  const { pharmacyMeta } = useApp();

  const [q, setQ] = useState('');
  const [warehouse, setWarehouse] = useState('Cả hai kho');
  const [category, setCategory] = useState('Tất cả phân loại');
  const [family, setFamily] = useState('Tất cả nhóm dược lý');
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<DrugStockItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    const qs = new URLSearchParams({
      page: String(page),
      limit: '15',
      warehouse,
      category,
      family,
    });
    if (q.trim()) qs.set('q', q.trim());
    apiRequest<{ total: number; totalPages: number; items: DrugStockItem[] }>(
      `/api/pharmacy/lookup?${qs}`
    )
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch(() => {});
  }, [q, warehouse, category, family, page]);

  return (
    <>
      <h1>Tra cứu thuốc</h1>

      <div className="note">
        Tóm tắt học tập theo hoạt chất đại diện. Khi gặp thuốc phối hợp, kiểm tra từng thành
        phần, hàm lượng và đường dùng. Liên kết mở trang tìm kiếm DailyMed / eMC trực tuyến.
      </div>

      <section className="card">
        <div className="pad stack">
          <div className="tw">
            <input
              type="search"
              placeholder="Mã DV, tên thương mại, hoạt chất hoặc nhóm dược lý"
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
              <option>Tất cả phân loại</option>
              {(pharmacyMeta?.categories || []).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              value={family}
              onChange={(e) => {
                setFamily(e.target.value);
                setPage(0);
              }}
            >
              <option>Tất cả nhóm dược lý</option>
              {(pharmacyMeta?.families || []).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="between wrap">
            <b>
              {total.toLocaleString('vi-VN')} bản ghi · Trang {page + 1} / {totalPages}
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
          caption="Tra cứu nhóm dược lý và nhãn thuốc"
          headers={[
            'Thuốc / Kho',
            'Hàm lượng',
            'Hoạt chất',
            'Phân loại',
            'Quy cách',
            'Nhóm dược lý / Tóm tắt',
            'Nguồn nhãn',
          ]}
          minWidth={980}
        >
          {items.map((item) => (
            <tr key={item.stockIndex}>
              <td>
                <b>{item.brandName}</b>
                <small>{item.serviceCode}</small>
                <span className={`pill ${item.warehouse === 'Nội trú' ? '' : 's0'}`}>
                  {item.warehouse}
                </span>
              </td>
              <td>{item.strength || '—'}</td>
              <td>{item.activeIngredient || '—'}</td>
              <td>{item.category}</td>
              <td>{item.packaging || '—'}</td>
              <td>
                {item.classInfo ? (
                  <>
                    <b className="green">{item.classInfo.groupName}</b>
                    <div>{item.classInfo.summary}</div>
                    {item.activeIngredient.includes('+') && (
                      <small>Phối hợp · rà soát đầy đủ thành phần</small>
                    )}
                  </>
                ) : (
                  <span className="pill s1">Cần xác minh</span>
                )}
              </td>
              <td>
                {item.links ? (
                  <div className="sources">
                    <a
                      href={item.links.dailyMed}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      DailyMed ↗
                    </a>
                    <a href={item.links.emc} target="_blank" rel="noopener noreferrer">
                      eMC ↗
                    </a>
                    {item.links.sampleLabel && (
                      <a
                        href={item.links.sampleLabel}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Nhãn mẫu ↗
                      </a>
                    )}
                  </div>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
    </>
  );
};
