import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';

export const AuthPage: React.FC = () => {
  const { login, register, serverMode, allowRoleSelection } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [className, setClassName] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const signedUser =
        mode === 'login'
          ? await login(email, password)
          : await register({
              email,
              password,
              fullName,
              studentCode,
              className,
              role,
            });
      if (signedUser.role === 'pharmacist') {
        navigate('/cdss/rules', { replace: true });
      } else if (signedUser.role === 'lecturer' || signedUser.role === 'admin') {
        navigate('/instructor', { replace: true });
      } else {
        navigate('/progress', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFillDemo = (demoEmail: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('Password123!');
    setError('');
  };

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div>
          <div className="brand" style={{ borderBottom: 'none', padding: 0 }}>
            <img src="/logo-hup.webp" alt="Logo Trường Đại học Dược Hà Nội" />
            <div>
              <b>EMR-HUP</b>
              <small>Trường Đại học Dược Hà Nội</small>
            </div>
          </div>

          <h1>Hệ thống Bệnh án điện tử mô phỏng &amp; Bài tập CDSS</h1>
          <p>
            Đăng nhập để thực hành rà soát 25 ca lâm sàng, thử kê đơn có cảnh báo tương tác
            thuốc, lưu nháp, nộp bài làm và nhận đánh giá trực tiếp trên hệ thống.
          </p>

          <div className="auth-hero-list">
            <div>✓ Không gian thực hành tách biệt cho từng sinh viên</div>
            <div>✓ Theo dõi tiến độ hoàn thành 25 ca bài tập &amp; điểm số</div>
            <div>✓ Bộ máy CDSS kiểm tra tương tác thuốc, ICD-10, xét nghiệm, dị ứng</div>
            <div>✓ Kết nối Supabase PostgreSQL &amp; triển khai tách đôi trên Render</div>
          </div>
        </div>

        <small style={{ color: '#a9d1c4' }}>
          Dữ liệu bệnh nhân trong hệ thống là dữ liệu giả lập phục vụ đào tạo dược lâm sàng.
        </small>
      </section>

      <section className="auth-card-wrap">
        <div className="auth-card stack">
          <div>
            <h2>{mode === 'login' ? 'Đăng nhập hệ thống' : 'Đăng ký tài khoản'}</h2>
            <small>
              {serverMode === 'supabase'
                ? 'Xác thực qua Supabase Auth'
                : 'Đang chạy chế độ Local Demo (có thể kết nối Supabase qua file .env)'}
            </small>
          </div>

          <div className="tab-bar" role="tablist" aria-label="Chọn chế độ tài khoản">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Đăng ký
            </button>
          </div>

          <form className="stack" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <label htmlFor="auth-fullname">
                  Họ và tên *
                  <input
                    id="auth-fullname"
                    name="fullname"
                    type="text"
                    autoComplete="name"
                    placeholder="Nguyễn Văn A"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    enterKeyHint="next"
                  />
                </label>

                <div className="tw">
                  <label htmlFor="auth-student-code">
                    Mã sinh viên
                    <input
                      id="auth-student-code"
                      name="studentCode"
                      type="text"
                      placeholder="2201001"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value)}
                      enterKeyHint="next"
                    />
                  </label>

                  <label htmlFor="auth-class-name">
                    Lớp
                    <input
                      id="auth-class-name"
                      name="className"
                      type="text"
                      placeholder="Dược K77A"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      enterKeyHint="next"
                    />
                  </label>
                </div>

                {allowRoleSelection && (
                  <label htmlFor="auth-role">
                    Vai trò (chỉ bật trong môi trường đào tạo/dev)
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                    >
                      <option value="student">Sinh viên</option>
                      <option value="pharmacist">Dược sĩ (Quản lý CDSS)</option>
                      <option value="lecturer">Giảng viên (Chấm bài &amp; CDSS)</option>
                    </select>
                  </label>
                )}
              </>
            )}

            <label htmlFor="auth-email">
              Email *
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                placeholder="email@hup.edu.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                enterKeyHint="next"
              />
            </label>

            <label htmlFor="auth-password">
              Mật khẩu *
              <div className="password-wrap">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
                  minLength={mode === 'register' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  enterKeyHint="done"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
            </label>

            {error && (
              <div className="alert s2" role="alert" style={{ margin: 0 }}>
                {error}
              </div>
            )}

            <button type="submit" className="primary" disabled={submitting}>
              {submitting
                ? 'Đang xử lý...'
                : mode === 'login'
                ? 'Đăng nhập'
                : 'Tạo tài khoản'}
            </button>
          </form>

          {serverMode !== 'supabase' && (
            <div className="note stack" style={{ gap: 8 }}>
              <b style={{ fontSize: 12 }}>Tài khoản demo (mật khẩu: Password123!)</b>
              <div className="row wrap">
                <button
                  type="button"
                  className="compact"
                  onClick={() => quickFillDemo('student@hup.edu.vn')}
                >
                  Sinh viên
                </button>
                <button
                  type="button"
                  className="compact"
                  onClick={() => quickFillDemo('pharmacist@hup.edu.vn')}
                >
                  Dược sĩ
                </button>
                <button
                  type="button"
                  className="compact"
                  onClick={() => quickFillDemo('lecturer@hup.edu.vn')}
                >
                  Giảng viên
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
