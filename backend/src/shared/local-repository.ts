import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { EmrRepository, AuthSessionResult } from './repository';
import {
  CdssCondition,
  CdssLogItem,
  CdssRule,
  ClinicalFrame,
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

interface LocalUserRow extends UserProfile {
  passwordHash: string;
}

interface RawSeedFile {
  patients: Array<Omit<PatientRecord, 'id'>>;
  exercises: Array<Omit<ExerciseItem, 'id' | 'patientId'>>;
  cdssRules: Array<Omit<CdssRule, 'id'>>;
  drugClasses: DrugClassItem[];
  drugsStock: DrugStockItem[];
  reference: ReferenceMetadata;
}

export class AppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class LocalRepository implements EmrRepository {
  readonly mode = 'local' as const;

  private users = new Map<string, LocalUserRow>();
  private patients: PatientRecord[] = [];
  private patientByCode = new Map<string, PatientRecord>();
  private exercises: ExerciseItem[] = [];
  private exerciseByPatientCode = new Map<string, ExerciseItem>();
  private cdssRules: CdssRule[] = [];
  private cdssLogs: CdssLogItem[] = [];
  private practiceStates = new Map<string, PracticeState>();
  private submissions = new Map<string, ExerciseSubmission>();
  private drugClasses: DrugClassItem[] = [];
  private drugsStock: DrugStockItem[] = [];
  private reference: ReferenceMetadata;

  constructor(seedFilePath?: string) {
    const resolvedPath =
      seedFilePath || path.resolve(__dirname, '../../../supabase/seed/seed-data.json');
    const raw = JSON.parse(fs.readFileSync(resolvedPath, 'utf8')) as RawSeedFile;

    this.reference = raw.reference;
    this.drugClasses = raw.drugClasses;

    const dupCounts = new Map<string, number>();
    for (const s of raw.drugsStock) {
      const k = `${s.warehouse}:${s.serviceCode}`;
      dupCounts.set(k, (dupCounts.get(k) || 0) + 1);
    }
    this.drugsStock = raw.drugsStock.map((s) => ({
      ...s,
      duplicateInWarehouse: (dupCounts.get(`${s.warehouse}:${s.serviceCode}`) || 0) > 1,
    }));

    this.patients = raw.patients.map((p) => {
      const rec: PatientRecord = {
        ...structuredClone(p),
        id: `local-patient-${p.code}`,
      };
      this.patientByCode.set(rec.code, rec);
      return rec;
    });

    this.exercises = raw.exercises.map((ex) => {
      const patient = this.patientByCode.get(ex.patientCode)!;
      const rec: ExerciseItem = {
        ...structuredClone(ex),
        id: `local-ex-${ex.patientCode}`,
        patientId: patient.id,
      };
      this.exerciseByPatientCode.set(rec.patientCode, rec);
      return rec;
    });

    this.cdssRules = raw.cdssRules.map((r, idx) => ({
      ...structuredClone(r),
      id: `local-rule-${idx + 1}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    this.seedDemoUsers();
  }

  private seedDemoUsers() {
    const hash = bcrypt.hashSync('Password123!', 10);
    const demos: Array<{
      id: string;
      email: string;
      fullName: string;
      studentCode: string | null;
      className: string | null;
      role: UserRole;
    }> = [
      {
        id: 'demo-student-1',
        email: 'student@hup.edu.vn',
        fullName: 'Nguyễn Minh Quân',
        studentCode: '2201001',
        className: 'Dược K77A',
        role: 'student',
      },
      {
        id: 'demo-pharmacist-1',
        email: 'pharmacist@hup.edu.vn',
        fullName: 'DS. Nguyễn Thu Hương',
        studentCode: 'DS01',
        className: null,
        role: 'pharmacist',
      },
      {
        id: 'demo-lecturer-1',
        email: 'lecturer@hup.edu.vn',
        fullName: 'TS. Trần Thị Lan',
        studentCode: 'GV01',
        className: 'Bộ môn Dược lâm sàng',
        role: 'lecturer',
      },
    ];

    for (const d of demos) {
      this.users.set(d.id, {
        ...d,
        passwordHash: hash,
        createdAt: new Date().toISOString(),
      });
    }
  }

  private toPublicUser(u: LocalUserRow): UserProfile {
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      studentCode: u.studentCode,
      className: u.className,
      role: u.role,
      createdAt: u.createdAt,
    };
  }

  private signToken(
    user: UserProfile,
    kind: 'guest' | 'lecturer' | 'user' = 'user'
  ): string {
    return jwt.sign(
      { sub: user.id, role: user.role, email: user.email, kind },
      env.jwtSecret,
      { expiresIn: '7d' }
    );
  }

  private verifyPasswordExact(inputPassword: string, expectedPassword: string): boolean {
    const a = crypto.createHash('sha256').update(inputPassword).digest();
    const b = crypto.createHash('sha256').update(expectedPassword).digest();
    return crypto.timingSafeEqual(a, b);
  }

  private sanitizeDeviceId(deviceId: string): string {
    const cleaned = (deviceId || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 48);
    return cleaned || crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }

  async registerUser(input: {
    email: string;
    password: string;
    fullName: string;
    studentCode?: string | null;
    className?: string | null;
    role: UserRole;
  }): Promise<AuthSessionResult> {
    const emailNorm = input.email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === emailNorm) {
        throw new AppError(409, 'Email này đã được đăng ký.');
      }
    }
    const id = `usr-${crypto.randomUUID()}`;
    const userRow: LocalUserRow = {
      id,
      email: emailNorm,
      fullName: input.fullName.trim(),
      studentCode: input.studentCode?.trim() || null,
      className: input.className?.trim() || null,
      role: input.role,
      passwordHash: await bcrypt.hash(input.password, 10),
      createdAt: new Date().toISOString(),
    };
    this.users.set(id, userRow);
    const pub = this.toPublicUser(userRow);
    return { token: this.signToken(pub), user: pub };
  }

  async loginUser(email: string, password: string): Promise<AuthSessionResult> {
    const emailNorm = email.trim().toLowerCase();
    const userRow = Array.from(this.users.values()).find((u) => u.email.toLowerCase() === emailNorm);
    if (!userRow) {
      throw new AppError(401, 'Email hoặc mật khẩu không đúng.');
    }
    const ok = await bcrypt.compare(password, userRow.passwordHash);
    if (!ok) {
      throw new AppError(401, 'Email hoặc mật khẩu không đúng.');
    }
    const pub = this.toPublicUser(userRow);
    return { token: this.signToken(pub, 'user'), user: pub };
  }

  async createOrResumeGuest(
    deviceId: string,
    role: 'student' | 'pharmacist' = 'student'
  ): Promise<AuthSessionResult> {
    const safeId = this.sanitizeDeviceId(deviceId);
    const id = `guest-${safeId}`;
    let userRow = this.users.get(id);
    if (!userRow) {
      userRow = {
        id,
        email: `guest.${safeId}@guest.emr-hup.local`,
        fullName: 'Sinh viên thực hành',
        studentCode: null,
        className: null,
        role: 'student',
        passwordHash: '',
        createdAt: new Date().toISOString(),
      };
      this.users.set(id, userRow);
    }
    const effectiveRole: 'student' | 'pharmacist' = role === 'pharmacist' ? 'pharmacist' : 'student';
    const pub: UserProfile = {
      ...this.toPublicUser(userRow),
      role: effectiveRole,
    };
    return { token: this.signToken(pub, 'guest'), user: pub };
  }

  async switchGuestMode(
    userId: string,
    role: 'student' | 'pharmacist'
  ): Promise<AuthSessionResult> {
    const userRow = this.users.get(userId);
    if (!userRow) throw new AppError(404, 'Không tìm thấy phiên người dùng.');
    const effectiveRole: 'student' | 'pharmacist' = role === 'pharmacist' ? 'pharmacist' : 'student';
    const pub: UserProfile = {
      ...this.toPublicUser(userRow),
      role: effectiveRole,
    };
    return { token: this.signToken(pub, 'guest'), user: pub };
  }

  async loginLecturerWithPassword(password: string): Promise<AuthSessionResult> {
    if (!this.verifyPasswordExact(password, env.lecturerPassword)) {
      throw new AppError(401, 'Mật khẩu giảng viên không đúng.');
    }
    const lec = this.users.get('demo-lecturer-1');
    if (!lec) throw new AppError(500, 'Chưa khởi tạo tài khoản giảng viên.');
    const pub = this.toPublicUser(lec);
    return { token: this.signToken(pub, 'lecturer'), user: pub };
  }

  async verifyToken(token: string): Promise<UserProfile | null> {
    try {
      const payload = jwt.verify(token, env.jwtSecret) as {
        sub?: string;
        role?: UserRole;
        kind?: 'guest' | 'lecturer' | 'user';
      };
      if (!payload.sub) return null;
      const userRow = this.users.get(payload.sub);
      if (!userRow) return null;
      const pub = this.toPublicUser(userRow);
      if (payload.kind === 'guest') {
        const guestRole: 'student' | 'pharmacist' =
          payload.role === 'pharmacist' ? 'pharmacist' : 'student';
        return { ...pub, role: guestRole };
      }
      if (payload.kind === 'lecturer') {
        if (!['lecturer', 'admin'].includes(pub.role)) return null;
        return pub;
      }
      return pub;
    } catch {
      return null;
    }
  }

  async updateUserProfile(
    userId: string,
    patch: { fullName?: string; studentCode?: string | null; className?: string | null }
  ): Promise<UserProfile> {
    const u = this.users.get(userId);
    if (!u) throw new AppError(404, 'Không tìm thấy người dùng.');
    if (patch.fullName !== undefined) u.fullName = patch.fullName.trim();
    if (patch.studentCode !== undefined) u.studentCode = patch.studentCode?.trim() || null;
    if (patch.className !== undefined) u.className = patch.className?.trim() || null;
    return this.toPublicUser(u);
  }

  async listProfiles(): Promise<UserProfile[]> {
    return Array.from(this.users.values()).map((u) => this.toPublicUser(u));
  }

  async getReference(): Promise<ReferenceMetadata> {
    return this.reference;
  }

  async getDrugClasses(): Promise<DrugClassItem[]> {
    return this.drugClasses;
  }

  async getDrugsStock(): Promise<DrugStockItem[]> {
    return this.drugsStock;
  }

  async getPatients(): Promise<PatientRecord[]> {
    return this.patients.map((p) => structuredClone(p));
  }

  async getPatientByCode(code: string): Promise<PatientRecord | null> {
    const p = this.patientByCode.get(code.toUpperCase());
    return p ? structuredClone(p) : null;
  }

  private buildDefaultFrame(input: {
    admitDate: string;
    story: string;
    vital: number[];
    labs: Array<number | null>;
    meds: PatientRecord['defaultMeds'];
    focusValue?: number | null;
  }): ClinicalFrame {
    return {
      frameIndex: 0,
      day: input.admitDate,
      hoursOffset: 0,
      sampleTime: '08:00',
      reportedTime: '08:45',
      visitTime: '09:00',
      vital: input.vital.slice(),
      labs: input.labs.slice(),
      focusValue: input.focusValue ?? null,
      meds: structuredClone(input.meds),
      stoppedMeds: [],
      evalText: input.story || 'Tiếp nhận bệnh nhân mới.',
      plan: 'Theo dõi diễn biến và đánh giá chỉ định thuốc.',
    };
  }

  private normalizeFrames(frames: ClinicalFrame[]): ClinicalFrame[] {
    const parseMs = (f: ClinicalFrame) => {
      const hhmm = (f.sampleTime || '08:00').slice(0, 5);
      const t = Date.parse(`${f.day}T${hhmm}:00Z`);
      return Number.isNaN(t) ? 0 : t;
    };
    const sorted = frames.map((f) => structuredClone(f));
    const baseMs = sorted.length ? parseMs(sorted[0]) : 0;
    return sorted.map((f, idx) => {
      const diffHours = baseMs ? Math.max(0, Math.round((parseMs(f) - baseMs) / 3600000)) : idx * 24;
      return {
        ...f,
        frameIndex: idx,
        hoursOffset: f.hoursOffset != null && f.hoursOffset >= 0 && idx > 0 && f.hoursOffset > 0
          ? f.hoursOffset
          : diffHours,
      };
    });
  }

  async createPatientCase(
    input: CreatePatientCaseInput
  ): Promise<{ patient: PatientRecord; exercise: ExerciseItem }> {
    const maxIndex = this.patients.reduce((m, p) => Math.max(m, p.caseIndex), -1);
    const nextIndex = maxIndex + 1;
    const code = (input.code?.trim() || `BA-26${String(nextIndex + 1).padStart(3, '0')}`).toUpperCase();
    if (this.patientByCode.has(code)) {
      throw new AppError(409, `Mã bệnh án ${code} đã tồn tại.`);
    }

    const fallbackVital = input.defaultVital?.length === 5 ? input.defaultVital : [120, 80, 76, 98, 36.7];
    const fallbackLabs = input.defaultLabs?.length === 6 ? input.defaultLabs : [4.2, 80, 5.2, 138, 1.2, null];
    const fallbackMeds = input.defaultMeds ? structuredClone(input.defaultMeds) : [];
    const rawFrames =
      input.frames && input.frames.length > 0
        ? input.frames
        : [
            this.buildDefaultFrame({
              admitDate: input.admitDate,
              story: input.story || '',
              vital: fallbackVital,
              labs: fallbackLabs,
              meds: fallbackMeds,
            }),
          ];
    const frames = this.normalizeFrames(rawFrames);
    const lastFrame = frames[frames.length - 1];
    const defaultVital = lastFrame.vital.length === 5 ? lastFrame.vital.slice() : fallbackVital;
    const defaultLabs = lastFrame.labs.length === 6 ? lastFrame.labs.slice() : fallbackLabs;
    const defaultMeds = structuredClone(lastFrame.meds || fallbackMeds);

    const patient: PatientRecord = {
      id: `local-patient-${code}`,
      caseIndex: nextIndex,
      code,
      name: input.name.trim(),
      sex: input.sex,
      age: Number(input.age),
      weight: Number(input.weight),
      height: Number(input.height),
      dx: input.dx.trim(),
      allergies: (input.allergies || '').trim(),
      ward: input.ward.trim(),
      story: (input.story || frames[0].evalText || '').trim(),
      pregnancyWeek: input.pregnancyWeek ?? null,
      admitDate: input.admitDate,
      dischargeDate: input.dischargeDate || null,
      isActive: !input.dischargeDate,
      history: (input.history || '').trim(),
      priorMeds: (input.priorMeds || '').trim(),
      focusMetric: (input.focusMetric || 'Creatinin').trim(),
      focusUnit: (input.focusUnit || 'µmol/L').trim(),
      clinicalTip: (input.clinicalTip || '').trim(),
      defaultMeds,
      defaultLabs,
      defaultVital,
      hasPacs: Boolean(input.hasPacs),
      pacsFinding: input.pacsFinding ?? null,
      pacsImageUrl: input.pacsImageUrl ?? null,
      frames,
    };

    const exercise: ExerciseItem = {
      id: `local-ex-${code}`,
      patientId: patient.id,
      patientCode: code,
      caseIndex: nextIndex,
      title: input.exercise?.title?.trim() || `Rà soát ca lâm sàng ${patient.name}`,
      prompt:
        input.exercise?.prompt?.trim() ||
        'Đối chiếu bệnh sử, xét nghiệm và đơn thuốc của bệnh nhân để nhận xét tính hợp lý và an toàn dùng thuốc.',
      selfAssessmentHint: input.exercise?.selfAssessmentHint?.trim() || '',
      demoDrug: input.exercise?.demoDrug?.trim() || null,
      sourceNote: input.exercise?.sourceNote?.trim() || null,
    };

    this.patients.push(patient);
    this.patientByCode.set(code, patient);
    this.exercises.push(exercise);
    this.exerciseByPatientCode.set(code, exercise);

    return { patient: structuredClone(patient), exercise: structuredClone(exercise) };
  }

  async updatePatientCase(
    code: string,
    patch: UpdatePatientCaseInput
  ): Promise<{ patient: PatientRecord; exercise: ExerciseItem } | null> {
    const upper = code.toUpperCase();
    const patient = this.patientByCode.get(upper);
    const exercise = this.exerciseByPatientCode.get(upper);
    if (!patient || !exercise) return null;

    if (patch.name !== undefined) patient.name = patch.name.trim();
    if (patch.sex !== undefined) patient.sex = patch.sex;
    if (patch.age !== undefined) patient.age = Number(patch.age);
    if (patch.weight !== undefined) patient.weight = Number(patch.weight);
    if (patch.height !== undefined) patient.height = Number(patch.height);
    if (patch.dx !== undefined) patient.dx = patch.dx.trim();
    if (patch.allergies !== undefined) patient.allergies = patch.allergies.trim();
    if (patch.ward !== undefined) patient.ward = patch.ward.trim();
    if (patch.story !== undefined) patient.story = patch.story.trim();
    if ('pregnancyWeek' in patch) patient.pregnancyWeek = patch.pregnancyWeek ?? null;
    if (patch.admitDate !== undefined) patient.admitDate = patch.admitDate;
    if ('dischargeDate' in patch) {
      patient.dischargeDate = patch.dischargeDate || null;
      patient.isActive = !patient.dischargeDate;
    }
    if (patch.history !== undefined) patient.history = patch.history.trim();
    if (patch.priorMeds !== undefined) patient.priorMeds = patch.priorMeds.trim();
    if (patch.focusMetric !== undefined) patient.focusMetric = patch.focusMetric.trim();
    if (patch.focusUnit !== undefined) patient.focusUnit = patch.focusUnit.trim();
    if (patch.clinicalTip !== undefined) patient.clinicalTip = patch.clinicalTip.trim();
    if (patch.defaultMeds !== undefined) patient.defaultMeds = structuredClone(patch.defaultMeds);
    if (patch.defaultLabs !== undefined) patient.defaultLabs = patch.defaultLabs.slice();
    if (patch.defaultVital !== undefined) patient.defaultVital = patch.defaultVital.slice();
    if (patch.hasPacs !== undefined) patient.hasPacs = Boolean(patch.hasPacs);
    if ('pacsFinding' in patch) patient.pacsFinding = patch.pacsFinding ?? null;
    if ('pacsImageUrl' in patch) patient.pacsImageUrl = patch.pacsImageUrl ?? null;

    if (patch.frames && patch.frames.length > 0) {
      const normalized = this.normalizeFrames(patch.frames);
      patient.frames = normalized;
      const lastFrame = normalized[normalized.length - 1];
      patient.defaultVital = lastFrame.vital.slice();
      patient.defaultLabs = lastFrame.labs.slice();
      patient.defaultMeds = structuredClone(lastFrame.meds);
    } else if (patient.frames.length > 0) {
      const lastIdx = patient.frames.length - 1;
      patient.frames[lastIdx] = {
        ...patient.frames[lastIdx],
        vital: patient.defaultVital.slice(),
        labs: patient.defaultLabs.slice(),
        meds: structuredClone(patient.defaultMeds),
        evalText: patient.story || patient.frames[lastIdx].evalText,
      };
    }

    if (patch.exercise) {
      if (patch.exercise.title !== undefined) exercise.title = patch.exercise.title.trim();
      if (patch.exercise.prompt !== undefined) exercise.prompt = patch.exercise.prompt.trim();
      if (patch.exercise.selfAssessmentHint !== undefined) {
        exercise.selfAssessmentHint = patch.exercise.selfAssessmentHint.trim();
      }
      if ('demoDrug' in patch.exercise) {
        exercise.demoDrug = patch.exercise.demoDrug?.trim() || null;
      }
      if ('sourceNote' in patch.exercise) {
        exercise.sourceNote = patch.exercise.sourceNote?.trim() || null;
      }
    }

    return { patient: structuredClone(patient), exercise: structuredClone(exercise) };
  }

  async deletePatientCase(code: string): Promise<boolean> {
    const upper = code.toUpperCase();
    const patient = this.patientByCode.get(upper);
    if (!patient) return false;
    const exercise = this.exerciseByPatientCode.get(upper);

    this.patients = this.patients.filter((p) => p.code !== upper);
    this.patientByCode.delete(upper);
    this.exercises = this.exercises.filter((e) => e.patientCode !== upper);
    this.exerciseByPatientCode.delete(upper);

    for (const [k, st] of this.practiceStates.entries()) {
      if (st.patientId === patient.id) this.practiceStates.delete(k);
    }
    if (exercise) {
      for (const [k, sub] of this.submissions.entries()) {
        if (sub.exerciseId === exercise.id) this.submissions.delete(k);
      }
    }
    return true;
  }

  private practiceKey(userId: string, patientId: string): string {
    return `${userId}:${patientId}`;
  }

  async getPracticeState(userId: string, patientId: string): Promise<PracticeState | null> {
    const st = this.practiceStates.get(this.practiceKey(userId, patientId));
    return st ? structuredClone(st) : null;
  }

  async upsertPracticeState(state: PracticeState): Promise<PracticeState> {
    const copy: PracticeState = {
      ...structuredClone(state),
      updatedAt: new Date().toISOString(),
    };
    this.practiceStates.set(this.practiceKey(copy.userId, copy.patientId), copy);
    return structuredClone(copy);
  }

  async deletePracticeState(userId: string, patientId: string): Promise<void> {
    this.practiceStates.delete(this.practiceKey(userId, patientId));
  }

  async getCdssRules(): Promise<CdssRule[]> {
    return structuredClone(this.cdssRules);
  }

  async createCdssRule(input: {
    drug: string;
    mode: number;
    level: number;
    note: string;
    conditions: CdssCondition[];
    isEnabled: boolean;
    createdBy: string;
  }): Promise<CdssRule> {
    const now = new Date().toISOString();
    const rec: CdssRule = {
      id: `local-rule-${crypto.randomUUID()}`,
      drug: input.drug,
      mode: input.mode,
      level: input.level,
      note: input.note,
      conditions: structuredClone(input.conditions),
      isEnabled: input.isEnabled,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.cdssRules.unshift(rec);
    return structuredClone(rec);
  }

  async updateCdssRule(
    id: string,
    patch: Partial<{
      drug: string;
      mode: number;
      level: number;
      note: string;
      conditions: CdssCondition[];
      isEnabled: boolean;
    }>
  ): Promise<CdssRule | null> {
    const rule = this.cdssRules.find((r) => r.id === id);
    if (!rule) return null;
    if (patch.drug !== undefined) rule.drug = patch.drug;
    if (patch.mode !== undefined) rule.mode = patch.mode;
    if (patch.level !== undefined) rule.level = patch.level;
    if (patch.note !== undefined) rule.note = patch.note;
    if (patch.conditions !== undefined) rule.conditions = structuredClone(patch.conditions);
    if (patch.isEnabled !== undefined) rule.isEnabled = patch.isEnabled;
    rule.updatedAt = new Date().toISOString();
    return structuredClone(rule);
  }

  async deleteCdssRule(id: string): Promise<boolean> {
    const idx = this.cdssRules.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    this.cdssRules.splice(idx, 1);
    return true;
  }

  async appendCdssLogs(entries: Array<Omit<CdssLogItem, 'id' | 'createdAt'>>): Promise<CdssLogItem[]> {
    const now = new Date().toISOString();
    const saved = entries.map((e) => ({
      ...structuredClone(e),
      id: `local-log-${crypto.randomUUID()}`,
      createdAt: now,
    }));
    this.cdssLogs.unshift(...saved);
    return structuredClone(saved);
  }

  async getCdssLogs(filter?: { userId?: string }): Promise<CdssLogItem[]> {
    const list = filter?.userId
      ? this.cdssLogs.filter((l) => l.userId === filter.userId)
      : this.cdssLogs;
    return structuredClone(list);
  }

  async clearCdssLogs(): Promise<number> {
    const count = this.cdssLogs.length;
    this.cdssLogs = [];
    return count;
  }

  async getExercises(): Promise<ExerciseItem[]> {
    return structuredClone(this.exercises);
  }

  async getExerciseByPatientCode(patientCode: string): Promise<ExerciseItem | null> {
    const ex = this.exerciseByPatientCode.get(patientCode.toUpperCase());
    return ex ? structuredClone(ex) : null;
  }

  private subKey(userId: string, exerciseId: string): string {
    return `${userId}:${exerciseId}`;
  }

  private enrichSubmission(sub: ExerciseSubmission): ExerciseSubmission {
    const u = this.users.get(sub.userId);
    const ex = this.exercises.find((e) => e.id === sub.exerciseId);
    return {
      ...structuredClone(sub),
      exerciseTitle: ex?.title,
      caseIndex: ex?.caseIndex,
      selfAssessmentHint: ex?.selfAssessmentHint,
      userEmail: u?.email,
      className: u?.className ?? null,
    };
  }

  async getSubmission(userId: string, exerciseId: string): Promise<ExerciseSubmission | null> {
    const sub = this.submissions.get(this.subKey(userId, exerciseId));
    return sub ? this.enrichSubmission(sub) : null;
  }

  async getSubmissionsByUser(userId: string): Promise<ExerciseSubmission[]> {
    return Array.from(this.submissions.values())
      .filter((s) => s.userId === userId)
      .map((s) => this.enrichSubmission(s));
  }

  async getAllSubmissions(): Promise<ExerciseSubmission[]> {
    return Array.from(this.submissions.values())
      .map((s) => this.enrichSubmission(s))
      .sort((a, b) => (b.submittedAt || b.updatedAt).localeCompare(a.submittedAt || a.updatedAt));
  }

  async getSubmissionById(id: string): Promise<ExerciseSubmission | null> {
    const sub = Array.from(this.submissions.values()).find((s) => s.id === id);
    return sub ? this.enrichSubmission(sub) : null;
  }

  async upsertSubmission(input: {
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
  }): Promise<ExerciseSubmission> {
    const key = this.subKey(input.userId, input.exerciseId);
    const existing = this.submissions.get(key);
    const now = new Date().toISOString();
    const rec: ExerciseSubmission = {
      id: existing?.id || `local-sub-${crypto.randomUUID()}`,
      userId: input.userId,
      exerciseId: input.exerciseId,
      patientCode: input.patientCode,
      studentName: input.studentName,
      studentCode: input.studentCode,
      answer: input.answer,
      refs: input.refs,
      status: input.status,
      snapshot: input.snapshot ? structuredClone(input.snapshot) : existing?.snapshot ?? null,
      score: input.status === 'draft' ? existing?.score ?? null : existing?.score ?? null,
      lecturerFeedback: existing?.lecturerFeedback ?? null,
      gradedBy: existing?.gradedBy ?? null,
      submittedAt: input.submittedAt !== undefined ? input.submittedAt : existing?.submittedAt ?? null,
      gradedAt: existing?.gradedAt ?? null,
      updatedAt: now,
    };
    this.submissions.set(key, rec);
    return this.enrichSubmission(rec);
  }

  async deleteSubmission(userId: string, exerciseId: string): Promise<void> {
    this.submissions.delete(this.subKey(userId, exerciseId));
  }

  async deleteSubmissionById(id: string): Promise<boolean> {
    for (const [k, sub] of this.submissions.entries()) {
      if (sub.id === id) {
        this.submissions.delete(k);
        return true;
      }
    }
    return false;
  }

  async deleteSubmissionsBulk(filter: {
    scope: 'graded' | 'draft' | 'all';
    className?: string;
    patientCode?: string;
  }): Promise<number> {
    let deleted = 0;
    for (const [k, sub] of Array.from(this.submissions.entries())) {
      const enriched = this.enrichSubmission(sub);
      if (filter.scope === 'graded' && sub.status !== 'graded') continue;
      if (filter.scope === 'draft' && sub.status !== 'draft') continue;
      if (filter.className && enriched.className !== filter.className) continue;
      if (filter.patientCode && sub.patientCode !== filter.patientCode.toUpperCase()) continue;
      this.submissions.delete(k);
      deleted++;
    }
    return deleted;
  }

  async gradeSubmission(
    id: string,
    input: { score: number; lecturerFeedback: string; gradedBy: string }
  ): Promise<ExerciseSubmission | null> {
    const sub = Array.from(this.submissions.values()).find((s) => s.id === id);
    if (!sub) return null;
    sub.score = input.score;
    sub.lecturerFeedback = input.lecturerFeedback;
    sub.gradedBy = input.gradedBy;
    sub.status = 'graded';
    sub.gradedAt = new Date().toISOString();
    sub.updatedAt = sub.gradedAt;
    return this.enrichSubmission(sub);
  }
}
