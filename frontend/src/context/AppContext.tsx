import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import {
  EffectivePatientState,
  MedTuple,
  PatientListItem,
  PharmacyMeta,
} from '../types';
import { useAuth } from './AuthContext';

interface ToastState {
  message: string;
  tone: '' | 's0' | 's1' | 's2';
}

interface OrderModalState {
  open: boolean;
  editIndex: number | null;
  presetDrug?: string;
  presetStockIndex?: number | null;
  initialMed?: MedTuple | null;
}

interface AppContextValue {
  patientCode: string;
  setPatientCode: (code: string) => void;
  patientState: EffectivePatientState | null;
  patientLoading: boolean;
  patientsList: PatientListItem[];
  pharmacyMeta: PharmacyMeta | null;
  refreshPatient: (code?: string) => Promise<void>;
  refreshPatientsList: () => Promise<void>;
  setPatientStateDirect: (st: EffectivePatientState) => void;
  startPracticeAt: (frameIndex: number) => Promise<EffectivePatientState | null>;
  toast: (message: string, tone?: ToastState['tone']) => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  orderModal: OrderModalState;
  openOrderModal: (opts?: Partial<Omit<OrderModalState, 'open'>>) => void;
  closeOrderModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [patientCode, setPatientCodeState] = useState('BA-26001');
  const [patientState, setPatientState] = useState<EffectivePatientState | null>(null);
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientsList, setPatientsList] = useState<PatientListItem[]>([]);
  const [pharmacyMeta, setPharmacyMeta] = useState<PharmacyMeta | null>(null);
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [orderModal, setOrderModal] = useState<OrderModalState>({
    open: false,
    editIndex: null,
  });
  const timerRef = useRef<number | null>(null);

  const toast = useCallback((message: string, tone: ToastState['tone'] = '') => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setToastState({ message, tone });
    timerRef.current = window.setTimeout(() => setToastState(null), 6000);
  }, []);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;

  const refreshPatient = useCallback(
    async (code?: string) => {
      if (!userId) return;
      const target = code || patientCode;
      setPatientLoading(true);
      try {
        const data = await apiRequest<EffectivePatientState>(`/api/patients/${target}`);
        setPatientState(data);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status !== 401) {
          toast(err instanceof Error ? err.message : 'Không tải được hồ sơ bệnh nhân.', 's2');
        }
      } finally {
        setPatientLoading(false);
      }
    },
    [patientCode, toast, userId]
  );

  const setPatientCode = useCallback(
    (code: string) => {
      setPatientCodeState(code);
      setPickerOpen(false);
    },
    []
  );

  const refreshPatientsList = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await apiRequest<{ items: PatientListItem[] }>('/api/patients');
      setPatientsList(res.items);
    } catch {
      // ignore
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setPatientState(null);
      setPatientsList([]);
      setPharmacyMeta(null);
      return;
    }
    refreshPatientsList();
    apiRequest<PharmacyMeta>('/api/pharmacy/meta')
      .then(setPharmacyMeta)
      .catch(() => {});
  }, [refreshPatientsList, userId, userRole]);

  useEffect(() => {
    if (!userId) return;
    refreshPatient(patientCode);
  }, [patientCode, refreshPatient, userId, userRole]);

  const startPracticeAt = useCallback(
    async (frameIndex: number) => {
      try {
        const data = await apiRequest<EffectivePatientState>(
          `/api/practice/${patientCode}/start`,
          {
            method: 'POST',
            body: JSON.stringify({ frameIndex }),
          }
        );
        setPatientState(data);
        toast('Đã mở bản thực hành tại mốc đã chọn.');
        return data;
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Không thể tạo bản thực hành.', 's2');
        return null;
      }
    },
    [patientCode, toast]
  );

  const openOrderModal = useCallback(
    (opts?: Partial<Omit<OrderModalState, 'open'>>) => {
      setOrderModal({
        open: true,
        editIndex: opts?.editIndex ?? null,
        presetDrug: opts?.presetDrug,
        presetStockIndex: opts?.presetStockIndex ?? null,
        initialMed: opts?.initialMed ?? null,
      });
    },
    []
  );

  const closeOrderModal = useCallback(() => {
    setOrderModal({ open: false, editIndex: null });
  }, []);

  return (
    <AppContext.Provider
      value={{
        patientCode,
        setPatientCode,
        patientState,
        patientLoading,
        patientsList,
        pharmacyMeta,
        refreshPatient,
        refreshPatientsList,
        setPatientStateDirect: setPatientState,
        startPracticeAt,
        toast,
        pickerOpen,
        setPickerOpen,
        orderModal,
        openOrderModal,
        closeOrderModal,
      }}
    >
      {children}
      {toastState && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`alert ${toastState.tone || ''}`} style={{ margin: 0 }}>
            {toastState.message}
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
