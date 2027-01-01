import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AppProvider } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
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

const RoleGuard: React.FC<{
  children: React.ReactNode;
  roles: UserRole[];
}> = ({ children, roles }) => {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return <Navigate to={user?.role === 'pharmacist' ? '/cdss/rules' : '/'} replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading && !user) {
    return (
      <AppShell>
        <div className="card pad stack">
          <div className="skeleton-bar" style={{ width: '38%', height: 22 }} />
          <div className="skeleton-bar" style={{ width: '72%', height: 14 }} />
          <div className="skeleton-bar" style={{ width: '54%', height: 14 }} />
        </div>
      </AppShell>
    );
  }

  if (!user) {
    return (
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
    );
  }

  const isStudentMode = user.role === 'student';

  return (
    <>
      <AppShell>
        <Routes>
          <Route path="/" element={isStudentMode ? <PatientListPage /> : <PatientOverviewPage />} />
          <Route path="/overview" element={<PatientOverviewPage />} />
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
              <RoleGuard roles={['pharmacist', 'lecturer', 'admin']}>
                <CdssRulesPage />
              </RoleGuard>
            }
          />
          <Route
            path="/cdss/logs"
            element={
              <RoleGuard roles={['pharmacist', 'lecturer', 'admin']}>
                <CdssLogsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/instructor"
            element={
              <RoleGuard roles={['lecturer', 'admin']}>
                <InstructorDashboardPage />
              </RoleGuard>
            }
          />
          <Route
            path="/instructor/patients"
            element={
              <RoleGuard roles={['lecturer', 'admin']}>
                <PatientManagerPage />
              </RoleGuard>
            }
          />
          <Route path="/help" element={<HelpPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <OrderModal />
    </>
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
