import {
  CdssCondition,
  CdssLogItem,
  CdssRule,
  CreatePatientCaseInput,
  DrugClassItem,
  DrugStockItem,
  ExerciseItem,
  ExerciseSubmission,
  PatientRecord,
  PracticeState,
  ReferenceMetadata,
  SubmissionStatus,
  UpdatePatientCaseInput,
  UserProfile,
  UserRole,
} from './types';

export interface AuthSessionResult {
  token: string;
  user: UserProfile;
}

export interface EmrRepository {
  readonly mode: 'local' | 'supabase';

  // Auth & Users
  registerUser(input: {
    email: string;
    password: string;
    fullName: string;
    studentCode?: string | null;
    className?: string | null;
    role: UserRole;
  }): Promise<AuthSessionResult>;
  loginUser(email: string, password: string): Promise<AuthSessionResult>;
  createOrResumeGuest(
    deviceId: string,
    role?: 'student' | 'pharmacist'
  ): Promise<AuthSessionResult>;
  switchGuestMode(
    userId: string,
    role: 'student' | 'pharmacist'
  ): Promise<AuthSessionResult>;
  loginLecturerWithPassword(password: string): Promise<AuthSessionResult>;
  verifyToken(token: string): Promise<UserProfile | null>;
  updateUserProfile(
    userId: string,
    patch: { fullName?: string; studentCode?: string | null; className?: string | null }
  ): Promise<UserProfile>;
  listProfiles(): Promise<UserProfile[]>;

  // Reference & Catalogs
  getReference(): Promise<ReferenceMetadata>;
  getDrugClasses(): Promise<DrugClassItem[]>;
  getDrugsStock(): Promise<DrugStockItem[]>;

  // Patients & Practice States
  getPatients(): Promise<PatientRecord[]>;
  getPatientByCode(code: string): Promise<PatientRecord | null>;
  createPatientCase(
    input: CreatePatientCaseInput
  ): Promise<{ patient: PatientRecord; exercise: ExerciseItem }>;
  updatePatientCase(
    code: string,
    patch: UpdatePatientCaseInput
  ): Promise<{ patient: PatientRecord; exercise: ExerciseItem } | null>;
  deletePatientCase(code: string): Promise<boolean>;
  getPracticeState(userId: string, patientId: string): Promise<PracticeState | null>;
  upsertPracticeState(state: PracticeState): Promise<PracticeState>;
  deletePracticeState(userId: string, patientId: string): Promise<void>;

  // CDSS Rules & Logs
  getCdssRules(): Promise<CdssRule[]>;
  createCdssRule(input: {
    drug: string;
    mode: number;
    level: number;
    note: string;
    conditions: CdssCondition[];
    isEnabled: boolean;
    createdBy: string;
  }): Promise<CdssRule>;
  updateCdssRule(
    id: string,
    patch: Partial<{
      drug: string;
      mode: number;
      level: number;
      note: string;
      conditions: CdssCondition[];
      isEnabled: boolean;
    }>
  ): Promise<CdssRule | null>;
  deleteCdssRule(id: string): Promise<boolean>;
  appendCdssLogs(entries: Array<Omit<CdssLogItem, 'id' | 'createdAt'>>): Promise<CdssLogItem[]>;
  getCdssLogs(filter?: { userId?: string }): Promise<CdssLogItem[]>;
  clearCdssLogs(): Promise<number>;

  // Exercises & Submissions
  getExercises(): Promise<ExerciseItem[]>;
  getExerciseByPatientCode(patientCode: string): Promise<ExerciseItem | null>;
  getSubmission(userId: string, exerciseId: string): Promise<ExerciseSubmission | null>;
  getSubmissionsByUser(userId: string): Promise<ExerciseSubmission[]>;
  getAllSubmissions(): Promise<ExerciseSubmission[]>;
  getSubmissionById(id: string): Promise<ExerciseSubmission | null>;
  upsertSubmission(input: {
    userId: string;
    exerciseId: string;
    patientCode: string;
    studentName: string;
    studentCode: string;
    answer: string;
    refs: string;
    status: SubmissionStatus;
    snapshot: ExerciseSubmission['snapshot'];
    submittedAt?: string | null;
  }): Promise<ExerciseSubmission>;
  deleteSubmission(userId: string, exerciseId: string): Promise<void>;
  deleteSubmissionById(id: string): Promise<boolean>;
  deleteSubmissionsBulk(filter: {
    scope: 'graded' | 'draft' | 'all';
    className?: string;
    patientCode?: string;
  }): Promise<number>;
  gradeSubmission(
    id: string,
    input: { score: number; lecturerFeedback: string; gradedBy: string }
  ): Promise<ExerciseSubmission | null>;
}
