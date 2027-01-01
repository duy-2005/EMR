export type UserRole = 'student' | 'pharmacist' | 'lecturer' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  studentCode: string | null;
  className: string | null;
  role: UserRole;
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

export interface EffectivePatientState {
  patient: PatientRecord;
  practiceState: unknown;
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

export interface PatientListItem {
  id: string;
  caseIndex: number;
  code: string;
  name: string;
  sex: string;
  age: number;
  weight: number;
  height: number;
  pregnancyWeek: number | null;
  ward: string;
  admitDate: string;
  dischargeDate: string | null;
  isActive: boolean;
  dx: string;
  mainDx: string;
  otherDx: string;
  allergies: string;
  defaultMeds: MedTuple[];
  computedLabs: Array<number | null>;
  selectedLabValue: number | null;
  selectedLabUnit: string | null;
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

export interface PharmacyMeta {
  activeIngredients: string[];
  categories: string[];
  families: string[];
  warehouses: string[];
  tests: string[];
  units: string[];
  stats: {
    total: number;
    inpatientCount: number;
    retailCount: number;
    missingActiveCount: number;
    distinctCodesCount: number;
  };
}

export type CdssCondition = [number, string, string | number, string | number];

export interface CdssRule {
  id: string;
  seedKey?: string | null;
  createdBy?: string | null;
  drug: string;
  mode: number;
  level: number;
  note: string;
  conditions: CdssCondition[];
  isEnabled: boolean;
  description?: string;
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
  actorName: string;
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

export interface ExerciseListItem {
  id: string;
  patientCode: string;
  patientName: string;
  ward: string;
  isActive: boolean;
  caseIndex: number;
  title: string;
  prompt: string;
  demoDrug: string | null;
  sourceNote: string | null;
  status: 'not_started' | 'draft' | 'submitted' | 'graded';
  score: number | null;
  lecturerFeedback: string | null;
  submittedAt: string | null;
  updatedAt: string | null;
}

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
  status: 'draft' | 'submitted' | 'graded';
  snapshot: ExerciseSnapshot | null;
  score: number | null;
  lecturerFeedback: string | null;
  submittedAt: string | null;
  gradedAt: string | null;
  updatedAt: string;
  userEmail?: string;
  className?: string | null;
}
