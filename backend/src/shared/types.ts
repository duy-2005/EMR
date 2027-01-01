export type UserRole = 'student' | 'pharmacist' | 'lecturer' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  studentCode: string | null;
  className: string | null;
  role: UserRole;
  createdAt?: string;
}

export type MedTuple = [
  drug: string,
  dose: string,
  route: string,
  freq: string,
  by?: string,
  stockIndex?: number,
];

export interface PracticeNote {
  a: string;
  b: string;
  t: string;
}

export interface ClinicalFrame {
  frameIndex: number;
  day: string;
  hoursOffset: number;
  sampleTime: string;
  reportedTime: string;
  visitTime: string;
  vital: number[];
  labs: Array<number | null>;
  focusValue: number | null;
  meds: MedTuple[];
  stoppedMeds: string[];
  evalText: string;
  plan: string;
}

export interface PatientRecord {
  id: string;
  caseIndex: number;
  code: string;
  name: string;
  sex: string;
  age: number;
  weight: number;
  height: number;
  dx: string;
  allergies: string;
  ward: string;
  story: string;
  pregnancyWeek: number | null;
  admitDate: string;
  dischargeDate: string | null;
  isActive: boolean;
  history: string;
  priorMeds: string;
  focusMetric: string;
  focusUnit: string;
  clinicalTip: string;
  defaultMeds: MedTuple[];
  defaultLabs: Array<number | null>;
  defaultVital: number[];
  hasPacs: boolean;
  pacsFinding: string | null;
  pacsImageUrl?: string | null;
  frames: ClinicalFrame[];
}

export interface ProfileOverride {
  age?: number;
  sex?: string;
  weight?: number;
  height?: number;
  pregnancyWeek?: number | null;
  allergies?: string;
  dx?: string;
}

export interface PracticeState {
  userId: string;
  patientId: string;
  patientCode: string;
  practiceFrameIndex: number | null;
  profileOverride: ProfileOverride | null;
  meds: MedTuple[];
  labs: Array<number | null>;
  vital: number[];
  notes: PracticeNote[];
  updatedAt: string;
}

export interface EffectivePatientState {
  patient: PatientRecord;
  practiceState: PracticeState | null;
  effective: {
    name: string;
    sex: string;
    age: number;
    weight: number;
    height: number;
    dx: string;
    allergies: string;
    pregnancyWeek: number | null;
    ward: string;
    admitDate: string;
    dischargeDate: string | null;
    story: string;
    meds: MedTuple[];
    labs: Array<number | null>;
    vital: number[];
    notes: PracticeNote[];
    isPractice: boolean;
    practiceFrameIndex: number | null;
    computedLabs: Array<number | null>;
  };
  visibleFrames: ClinicalFrame[];
}

export interface DrugClassItem {
  classIndex: number;
  groupName: string;
  summary: string;
}

export interface DrugStockItem {
  stockIndex: number;
  serviceCode: string;
  brandName: string;
  strength: string;
  activeIngredient: string;
  category: string;
  packaging: string;
  warehouse: string;
  classIndex: number | null;
  duplicateInWarehouse?: boolean;
  classInfo?: DrugClassItem | null;
  links?: {
    dailyMed: string;
    emc: string;
    sampleLabel: string | null;
  };
}

export interface ReferenceMetadata {
  activeIngredients: string[];
  originalDrugs: string[];
  ukMap: Record<string, string>;
  sampleLabels: Record<string, string>;
  noLabs: string[];
  tests: string[];
  units: string[];
  refs: Array<[number, number] | null>;
  modes: string[];
  levels: string[];
  types: string[];
  vitNames: string[];
  vitUnits: string[];
  palette: string[];
}

// Condition tuple matches EMR-HUP.html format:
// [type (0..5), value (drug/ICD/lab name/''), lo (number|string), hi (number|string)]
export type CdssCondition = [number, string, string | number, string | number];

export interface CdssRule {
  id: string;
  seedKey?: string | null;
  drug: string;
  mode: number; // 0: Thông tin, 1: Cảnh báo, 2: Chặn
  level: number; // 0: Thấp, 1: Trung bình, 2: Cao
  note: string;
  conditions: CdssCondition[];
  isEnabled: boolean;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CdssHit {
  rule: CdssRule;
  description: string;
  action: string;
}

export interface CdssEvaluationResult {
  hits: CdssHit[];
  blocked: boolean;
  hasWarning: boolean;
  contextSnapshot: string;
  orderSummary: string;
}

export interface CdssLogItem {
  id: string;
  userId: string | null;
  actorName: string;
  patientId: string | null;
  patientCode: string;
  patientName: string;
  ward: string;
  contextSnapshot: string;
  orderSummary: string;
  ruleSnapshot: {
    id?: string;
    drug: string;
    mode: number;
    level: number;
    note: string;
    conditions: CdssCondition[];
    description?: string;
  };
  action: string;
  reason: string;
  createdAt: string;
}

export interface ExerciseItem {
  id: string;
  patientId: string;
  patientCode: string;
  caseIndex: number;
  title: string;
  prompt: string;
  selfAssessmentHint: string;
  demoDrug: string | null;
  sourceNote: string | null;
}

export type SubmissionStatus = 'draft' | 'submitted' | 'graded';

export interface ExerciseSnapshot {
  student: string;
  code: string;
  answer: string;
  refs: string;
  saved: string;
  when: string;
  no: number;
  patient: string;
  pid: string;
  sex: string;
  age: number;
  ward: string;
  week: number | null;
  title: string;
  question: string;
  dx: string;
  story: string;
  status: string;
  allergy: string;
  history: string;
  prior: string;
  meds: string;
  vital: string;
  labs: string;
  submittedAt?: string;
  lastEditedAt?: string | null;
  practiceActions?: Array<{ time: string; action: string; detail: string }>;
  cdssEvents?: Array<{
    time: string;
    orderSummary: string;
    drug: string;
    mode: number;
    action: string;
    reason: string;
  }>;
}

export interface ExerciseSubmission {
  id: string;
  userId: string;
  exerciseId: string;
  patientCode: string;
  exerciseTitle?: string;
  caseIndex?: number;
  selfAssessmentHint?: string;
  studentName: string;
  studentCode: string;
  answer: string;
  refs: string;
  status: SubmissionStatus;
  snapshot: ExerciseSnapshot | null;
  score: number | null;
  lecturerFeedback: string | null;
  gradedBy: string | null;
  submittedAt: string | null;
  gradedAt: string | null;
  updatedAt: string;
  userEmail?: string;
  className?: string | null;
}

export interface PatientExerciseInput {
  title: string;
  prompt: string;
  selfAssessmentHint?: string;
  demoDrug?: string | null;
  sourceNote?: string | null;
}

export interface CreatePatientCaseInput {
  code?: string;
  name: string;
  sex: string;
  age: number;
  weight: number;
  height: number;
  dx: string;
  allergies?: string;
  ward: string;
  story?: string;
  pregnancyWeek?: number | null;
  admitDate: string;
  dischargeDate?: string | null;
  history?: string;
  priorMeds?: string;
  focusMetric?: string;
  focusUnit?: string;
  clinicalTip?: string;
  defaultMeds?: MedTuple[];
  defaultLabs?: Array<number | null>;
  defaultVital?: number[];
  hasPacs?: boolean;
  pacsFinding?: string | null;
  pacsImageUrl?: string | null;
  frames?: ClinicalFrame[];
  exercise?: PatientExerciseInput;
}

export type UpdatePatientCaseInput = Partial<CreatePatientCaseInput>;

export interface PatientFilterParams {
  q?: string;
  dxq?: string;
  scope?: 'all' | 'main' | 'comorbid';
  mq?: string;
  state?: 'all' | 'active' | 'discharged';
  admitDate?: string;
  dischargeDate?: string;
  ageMin?: string;
  ageMax?: string;
  weekMin?: string;
  weekMax?: string;
  labIndex?: number;
  labMin?: string;
  labMax?: string;
}

export interface StockQueryParams {
  q?: string;
  warehouse?: string;
  category?: string;
  flag?: 'all' | 'missing_active' | 'duplicate_code';
  family?: string;
  page?: number;
  limit?: number;
}
