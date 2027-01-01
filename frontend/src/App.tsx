import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AppProvider } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './features/auth/AuthPage';
import { CdssLogsPage } from './features/cdss-admin/CdssLogsPage';
import { CdssRulesPage } from './features/cdss-admin/CdssRulesPage';
import { LisPage } from './features/emr/LisPage';
import { PacsPage } from './features/emr/PacsPage';
import { PatientListPage } from './features/emr/PatientListPage';
import { PatientOverviewPage } from './features/emr/PatientOverviewPage';
import { PatientProfilePage } from './features/emr/PatientProfilePage';
import { ExerciseDetailPage } from './features/exercises/ExerciseDetailPage';
import { ExerciseListPage } from './features/exercises/ExerciseListPage';
import { HelpPage } from './features/help/HelpPage';
import { InstructorDashboardPage } from './features/instructor/InstructorDashboardPage';
import { PatientManagerPage } from './features/instructor/PatientManagerPage';
import { DrugLookupPage } from './features/pharmacy/DrugLookupPage';
import { InventoryPage } from './features/pharmacy/InventoryPage';
import { OrderModal } from './features/prescribing/OrderModal';
import { TreatmentPage } from './features/prescribing/TreatmentPage';
import { UserRole } from './types';

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  roles?: UserRole[];
}> = ({ children, roles }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="pad">Đang kiểm tra phiên đăng nhập...</div>;
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={user.role === 'pharmacist' ? '/cdss/rules' : '/'} replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        Đang khởi tạo EMR-HUP...
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={user ? <Navigate to="/" replace /> : <AuthPage />} />
      <Route
        path="/*"
        element={
          user ? (
            <>
              <AppShell>
                <Routes>
                  <Route path="/" element={<PatientOverviewPage />} />
                  <Route path="/patients" element={<PatientListPage />} />
                  <Route path="/profile" element={<PatientProfilePage />} />
                  <Route path="/treatment" element={<TreatmentPage />} />
                  <Route path="/lis" element={<LisPage />} />
                  <Route path="/pacs" element={<PacsPage />} />
                  <Route path="/inventory" element={<InventoryPage />} />
                  <Route path="/lookup" element={<DrugLookupPage />} />
                  <Route path="/progress" element={<ExerciseListPage />} />
                  <Route path="/exercises" element={<ExerciseDetailPage />} />
                  <Route
                    path="/cdss/rules"
                    element={
                      <ProtectedRoute roles={['pharmacist', 'lecturer', 'admin']}>
                        <CdssRulesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/cdss/logs"
                    element={
                      <ProtectedRoute roles={['pharmacist', 'lecturer', 'admin']}>
                        <CdssLogsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/instructor"
                    element={
                      <ProtectedRoute roles={['lecturer', 'admin']}>
                        <InstructorDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/instructor/patients"
                    element={
                      <ProtectedRoute roles={['lecturer', 'admin']}>
                        <PatientManagerPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/help" element={<HelpPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
              <OrderModal />
            </>
          ) : (
            <div style={{ padding: 40, textAlign: 'center' }}>
              <h2>Không thể kết nối Backend EMR-HUP</h2>
              <p className="muted" style={{ marginTop: 8 }}>
                Vui lòng đảm bảo server Backend đang chạy và thử tải lại trang.
              </p>
              <button
                type="button"
                className="primary"
                style={{ marginTop: 14 }}
                onClick={() => window.location.reload()}
              >
                Tải lại trang
              </button>
            </div>
          )
        }
      />
    </Routes>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppProvider>
          <AppRoutes />
        </AppProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
