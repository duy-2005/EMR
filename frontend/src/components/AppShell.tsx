import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Icon } from './Icons';
import { ModalDialog } from './ModalDialog';

interface NavItem {
  to: string;
  label: string;
  icon: number;
}

const PAGE_TITLES: Record<string, string> = {
  '/': 'Bệnh án bệnh nhân',
  '/overview': 'Tổng quan ca bệnh',
  '/patients': 'Danh sách bệnh nhân',
  '/profile': 'Hồ sơ & Diễn biến',
  '/treatment': 'Kê đơn & Điều trị',
  '/lis': 'Xét nghiệm · LIS',
  '/pacs': 'Hình ảnh · PACS',
  '/inventory': 'Kho thuốc',
  '/lookup': 'Tra cứu thuốc',
  '/exercises': 'Bài tập & Nộp bài',
  '/progress': 'Tiến độ bài tập',
  '/cdss/rules': 'Quy tắc CDSS',
  '/cdss/logs': 'Lịch sử cảnh báo',
  '/instructor': 'Quản lý & Chấm bài',
  '/instructor/patients': 'Quản lý bệnh án',
  '/help': 'Hướng dẫn',
};

const STUDENT_CASE_PATHS = ['/overview', '/profile', '/lis', '/pacs', '/treatment', '/exercises'];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, switchRole, loginLecturer, exitLecturer } = useAuth();
  const { patientCode, patientsList, setPatientCode, pickerOpen, setPickerOpen, toast } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [lecturerModalOpen, setLecturerModalOpen] = useState(false);
  const [lecturerPassword, setLecturerPassword] = useState('');
  const [showLecPassword, setShowLecPassword] = useState(false);
  const [lecError, setLecError] = useState('');
  const [switching, setSwitching] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const role = user?.role ?? 'student';
  const isStudentMode = role === 'student';
  const isStaff = ['pharmacist', 'lecturer', 'admin'].includes(role);
  const isLecturer = ['lecturer', 'admin'].includes(role);
  const isPharmacistOnly = role === 'pharmacist';
  const isOnStudentCase = STUDENT_CASE_PATHS.includes(location.pathname);

  const handleSwitch = async (nextRole: 'student' | 'pharmacist') => {
    if (!user || user.role === nextRole) return;
    setSwitching(true);
    try {
      await switchRole(nextRole);
      if (nextRole === 'pharmacist') {
        navigate('/cdss/rules');
        toast('Đã chuyển sang chế độ Dược sĩ (CDSS).', 's0');
      } else {
        if (location.pathname.startsWith('/cdss') || location.pathname.startsWith('/instructor')) {
          navigate('/');
        }
        toast('Đã chuyển sang chế độ Bác sĩ.', 's0');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Không thể chuyển vai trò.', 's2');
    } finally {
      setSwitching(false);
    }
  };

  const handleLecturerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLecError('');
    setSwitching(true);
    try {
      await loginLecturer(lecturerPassword);
      setLecturerModalOpen(false);
      setLecturerPassword('');
      setShowLecPassword(false);
      navigate('/instructor');
      toast('Đăng nhập Giảng viên thành công.');
    } catch (err) {
      setLecError(err instanceof Error ? err.message : 'Mật khẩu không đúng.');
    } finally {
      setSwitching(false);
    }
  };

  const handleExitLecturer = async () => {
    setSwitching(true);
    try {
      await exitLecturer();
      navigate('/');
      toast('Đã thoát chế độ Giảng viên, quay về chế độ Bác sĩ.', 's0');
    } finally {
      setSwitching(false);
    }
  };

  const clinicalNav: NavItem[] = isPharmacistOnly
    ? [
        { to: '/cdss/rules', label: 'Quy tắc CDSS', icon: 6 },
        { to: '/cdss/logs', label: 'Lịch sử cảnh báo', icon: 8 },
        { to: '/patients', label: 'Danh sách bệnh nhân', icon: 1 },
        { to: '/inventory', label: 'Kho thuốc', icon: 3 },
      ]
    : isStudentMode
    ? [
        { to: '/', label: 'Danh sách bệnh nhân', icon: 1 },
        { to: '/progress', label: 'Tiến độ bài tập', icon: 21 },
        { to: '/overview', label: `Ca đang mở (${patientCode})`, icon: 0 },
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

  const studyNav: NavItem[] = isStudentMode
    ? [
        { to: '/inventory', label: 'Kho thuốc', icon: 3 },
        { to: '/lookup', label: 'Tra cứu thuốc', icon: 7 },
        { to: '/help', label: 'Hướng dẫn', icon: 9 },
      ]
    : [
        { to: '/lookup', label: 'Tra cứu thuốc', icon: 7 },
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

  const pageTitle =
    isStudentMode && location.pathname === '/'
      ? 'Danh sách bệnh nhân'
      : PAGE_TITLES[location.pathname] || 'EMR-HUP';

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

        <div className="cap">{isPharmacistOnly ? 'Dược lâm sàng & CDSS' : 'Bệnh án điện tử mô phỏng'}</div>
        {clinicalNav.map((item) => {
          const forceActive =
            isStudentMode &&
            ((item.to === '/' && location.pathname === '/patients') ||
              (item.to === '/overview' && isOnStudentCase));
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav ${isActive || forceActive ? 'on' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon id={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <div className="cap">
          {isStudentMode ? 'Tra cứu & Hỗ trợ' : isStaff && !isPharmacistOnly ? 'Giảng dạy & Học tập' : 'Học tập'}
        </div>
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
          <div className="foot-card">
            <div className="foot-author">
              Tác giả và bản quyền bởi <b>PGS.TS. Nguyễn Thành Hải</b>, Trường Đại học Dược Hà Nội
            </div>
            <div className="foot-divider" />
            <p className="foot-note">
              Chỉ dùng cho đào tạo dược sĩ về lĩnh vực chuyển đổi số trong dược bệnh viện.
            </p>
          </div>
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

          <div className="row wrap" style={{ gap: 8 }}>
            <div
              className="row"
              style={{
                background: '#eff5f3',
                padding: 3,
                borderRadius: 9,
                gap: 3,
              }}
              role="group"
              aria-label="Chọn chế độ làm việc"
            >
              <button
                type="button"
                className={`compact ${role === 'student' ? 'primary' : ''}`}
                style={role === 'student' ? undefined : { border: 'none', background: 'transparent' }}
                disabled={switching || !user}
                onClick={() => handleSwitch('student')}
              >
                Bác sĩ
              </button>
              <button
                type="button"
                className={`compact ${role === 'pharmacist' ? 'primary' : ''}`}
                style={role === 'pharmacist' ? undefined : { border: 'none', background: 'transparent' }}
                disabled={switching || !user}
                onClick={() => handleSwitch('pharmacist')}
              >
                Dược sĩ
              </button>
            </div>

            {isLecturer ? (
              <div className="row" style={{ gap: 6 }}>
                <span className="pill">Giảng viên</span>
                <button
                  type="button"
                  className="compact"
                  disabled={switching}
                  onClick={handleExitLecturer}
                >
                  <Icon id={20} size={15} /> Thoát GV
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="compact"
                disabled={switching}
                onClick={() => {
                  setLecError('');
                  setLecturerPassword('');
                  setLecturerModalOpen(true);
                }}
              >
                Giảng viên 🔒
              </button>
            )}
          </div>
        </header>

        <article className="content stack">{children}</article>
      </main>

      <ModalDialog
        open={lecturerModalOpen}
        title="Đăng nhập Giảng viên"
        onClose={() => setLecturerModalOpen(false)}
        width="min(420px, 94vw)"
      >
        <form className="stack" onSubmit={handleLecturerSubmit}>
          <small>
            Nhập mật khẩu giảng viên để mở Quản lý bệnh án, Chấm bài &amp; Đáp án gợi ý.
          </small>
          <label htmlFor="lecturer-password-input">
            Mật khẩu giảng viên
            <div className="password-wrap">
              <input
                id="lecturer-password-input"
                type={showLecPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Nhập mật khẩu..."
                value={lecturerPassword}
                onChange={(e) => setLecturerPassword(e.target.value)}
                required
                autoFocus
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowLecPassword((v) => !v)}
              >
                {showLecPassword ? 'Ẩn' : 'Hiện'}
              </button>
            </div>
          </label>
          {lecError && (
            <div className="alert s2" role="alert" style={{ margin: 0 }}>
              {lecError}
            </div>
          )}
          <button type="submit" className="primary" disabled={switching}>
            {switching ? 'Đang kiểm tra...' : 'Đăng nhập'}
          </button>
        </form>
      </ModalDialog>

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
                if (isStudentMode && (location.pathname === '/' || location.pathname === '/patients')) {
                  navigate('/overview');
                } else if (!isStudentMode && location.pathname === '/patients') {
                  navigate('/');
                }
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
