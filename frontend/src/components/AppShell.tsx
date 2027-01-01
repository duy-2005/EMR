import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS } from '../lib/constants';
import { Icon } from './Icons';
import { ModalDialog } from './ModalDialog';

interface NavItem {
  to: string;
  label: string;
  icon: number;
}

const PAGE_TITLES: Record<string, string> = {
  '/': 'Bệnh án bệnh nhân',
  '/patients': 'Danh sách bệnh nhân',
  '/profile': 'Hồ sơ bệnh án',
  '/treatment': 'Kê đơn & điều trị',
  '/lis': 'Xét nghiệm · LIS',
  '/pacs': 'Hình ảnh - PACS',
  '/inventory': 'Kho thuốc',
  '/lookup': 'Tra cứu thuốc',
  '/exercises': 'Bài tập thực hành',
  '/progress': 'Tiến độ bài tập',
  '/cdss/rules': 'Quy tắc CDSS',
  '/cdss/logs': 'Lịch sử cảnh báo',
  '/instructor': 'Quản lý & Chấm bài',
  '/instructor/patients': 'Quản lý bệnh án',
  '/help': 'Hướng dẫn',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, serverMode } = useAuth();
  const { patientsList, setPatientCode, pickerOpen, setPickerOpen } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) return null;

  const isStaff = ['pharmacist', 'lecturer', 'admin'].includes(user.role);
  const isLecturer = ['lecturer', 'admin'].includes(user.role);
  const isPharmacistOnly = user.role === 'pharmacist';

  const clinicalNav: NavItem[] = isPharmacistOnly
    ? [
        { to: '/cdss/rules', label: 'Quy tắc CDSS', icon: 6 },
        { to: '/cdss/logs', label: 'Lịch sử cảnh báo', icon: 8 },
        { to: '/patients', label: 'Danh sách bệnh nhân', icon: 1 },
        { to: '/inventory', label: 'Kho thuốc', icon: 3 },
      ]
    : [
        { to: '/', label: 'Bệnh án bệnh nhân', icon: 0 },
        { to: '/patients', label: 'Danh sách bệnh nhân', icon: 1 },
        { to: '/profile', label: 'Hồ sơ bệnh án', icon: 2 },
        { to: '/treatment', label: 'Kê đơn & điều trị', icon: 3 },
        { to: '/lis', label: 'Xét nghiệm · LIS', icon: 4 },
        { to: '/pacs', label: 'Hình ảnh - PACS', icon: 5 },
        { to: '/inventory', label: 'Kho thuốc', icon: 3 },
      ];

  const studyNav: NavItem[] = [
    { to: '/lookup', label: 'Tra cứu thuốc', icon: 7 },
    ...(user.role === 'student'
      ? [
          { to: '/progress', label: 'Tiến độ bài tập', icon: 21 },
          { to: '/exercises', label: 'Bài tập thực hành', icon: 7 },
        ]
      : []),
    ...(isLecturer
      ? [
          { to: '/exercises', label: 'Ngân hàng đề & Đáp án', icon: 7 },
          { to: '/instructor/patients', label: 'Quản lý bệnh án', icon: 2 },
          { to: '/instructor', label: 'Chấm bài & Thống kê', icon: 8 },
          { to: '/cdss/rules', label: 'Quy tắc CDSS', icon: 6 },
          { to: '/cdss/logs', label: 'Lịch sử cảnh báo', icon: 8 },
        ]
      : []),
    { to: '/help', label: 'Hướng dẫn', icon: 9 },
  ];

  const initials = user.fullName
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const pageTitle = PAGE_TITLES[location.pathname] || 'EMR-HUP';

  const filteredPatients = patientsList.filter((p) => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return true;
    return `${p.name} ${p.code} ${p.ward} ${p.dx}`.toLowerCase().includes(q);
  });

  return (
    <>
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'show' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`sidebar ${sidebarOpen ? 'show' : ''}`} aria-label="Điều hướng chính">
        <div className="brand">
          <img src="/logo-hup.webp" alt="Logo Trường Đại học Dược Hà Nội" />
          <div>
            <b>EMR-HUP</b>
            <small>Đào tạo dược lâm sàng</small>
          </div>
        </div>

        <div className="cap">{isPharmacistOnly ? 'Dược lâm sàng & CDSS' : 'Bệnh án mô phỏng'}</div>
        {clinicalNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
            onClick={() => setSidebarOpen(false)}
          >
            <Icon id={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="cap">{isStaff && !isPharmacistOnly ? 'Giảng dạy & Học tập' : 'Học tập'}</div>
        {studyNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
            onClick={() => setSidebarOpen(false)}
          >
            <Icon id={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="foot">
          <div>● Môi trường {serverMode === 'supabase' ? 'Supabase' : 'Local Demo'}</div>
          <small style={{ color: '#9cc7b8', marginTop: 4 }}>
            Chỉ dùng cho đào tạo dược lâm sàng
          </small>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="row">
            <button
              type="button"
              className="mobile-only compact"
              aria-label="Mở menu điều hướng"
              onClick={() => setSidebarOpen(true)}
            >
              <Icon id={12} />
            </button>
            <div className="row crumb">
              <span className="muted">
                {isPharmacistOnly ? 'Quản lý CDSS' : isLecturer ? 'Giảng viên / EMR' : 'Thực hành EMR'}
              </span>
              <span>›</span>
              <b>{pageTitle}</b>
            </div>
          </div>

          <div className="row">
            <div className="avatar" aria-hidden="true">
              {initials || 'SV'}
            </div>
            <div className="who">
              <b style={{ display: 'block', fontSize: 13 }}>{user.fullName}</b>
              <small style={{ fontSize: 12 }}>
                {ROLE_LABELS[user.role] || user.role}
                {user.studentCode ? ` · ${user.studentCode}` : ''}
                {user.className ? ` · ${user.className}` : ''}
              </small>
            </div>
            <button
              type="button"
              className="compact"
              onClick={() => {
                logout();
                navigate('/auth');
              }}
            >
              <Icon id={20} size={16} />
              <span>Đăng xuất</span>
            </button>
          </div>
        </header>

        <article className="content stack">{children}</article>
      </main>

      <ModalDialog
        open={pickerOpen}
        title={`Chọn trong ${patientsList.length} bệnh án`}
        onClose={() => setPickerOpen(false)}
      >
        <input
          type="search"
          placeholder="Tìm tên, mã bệnh án, khoa hoặc mã ICD-10..."
          value={pickerQuery}
          onChange={(e) => setPickerQuery(e.target.value)}
          autoFocus
        />
        <div className="stack" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {filteredPatients.map((p) => (
            <button
              key={p.code}
              type="button"
              className="pick"
              onClick={() => {
                setPatientCode(p.code);
                if (location.pathname === '/patients') navigate('/');
              }}
            >
              <span>
                <b>
                  {p.name} · {p.code}
                </b>
                <small>
                  {p.ward} · {p.age} tuổi · {p.mainDx}
                  {p.dischargeDate ? ' · Đã ra viện' : ' · Đang điều trị'}
                </small>
              </span>
              <Icon id={17} size={16} />
            </button>
          ))}
          {!filteredPatients.length && <p className="muted">Không có bệnh án phù hợp.</p>}
        </div>
      </ModalDialog>
    </>
  );
};
