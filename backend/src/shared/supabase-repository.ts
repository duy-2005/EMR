import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { AppError } from './local-repository';
import { AuthSessionResult, EmrRepository } from './repository';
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

function assertDb<T>(res: { data: T; error: { message: string } | null }, context: string): NonNullable<T> {
  if (res.error) {
    throw new AppError(500, `${context}: ${res.error.message}`);
  }
  if (res.data == null) {
    throw new AppError(500, `${context}: không có dữ liệu trả về`);
  }
  return res.data as NonNullable<T>;
}

export class SupabaseRepository implements EmrRepository {
  readonly mode = 'supabase' as const;

  // In-memory cache to avoid redundant Supabase round-trips on static/semi-static data
  private static readonly SEMI_STATIC_TTL_MS = 5 * 60 * 1000;
  private static readonly PROFILE_TTL_MS = 60 * 1000;
  private static readonly MAX_PROFILE_CACHE = 2000;

  private referencePromise: Promise<ReferenceMetadata> | null = null;
  private drugClassesPromise: Promise<DrugClassItem[]> | null = null;
  private drugsStockPromise: Promise<DrugStockItem[]> | null = null;

  private patientsCache: { data: PatientRecord[]; expiresAt: number } | null = null;
  private patientsInFlight: Promise<PatientRecord[]> | null = null;

  private exercisesCache: { data: ExerciseItem[]; expiresAt: number } | null = null;
  private exercisesInFlight: Promise<ExerciseItem[]> | null = null;

  private cdssRulesCache: { data: CdssRule[]; expiresAt: number } | null = null;
  private cdssRulesInFlight: Promise<CdssRule[]> | null = null;

  private profileCache = new Map<string, { data: UserProfile; expiresAt: number }>();

  private setCachedProfile(profile: UserProfile): void {
    if (this.profileCache.size >= SupabaseRepository.MAX_PROFILE_CACHE) {
      const oldestKey = this.profileCache.keys().next().value;
      if (oldestKey) this.profileCache.delete(oldestKey);
    }
    this.profileCache.set(profile.id, {
      data: profile,
      expiresAt: Date.now() + SupabaseRepository.PROFILE_TTL_MS,
    });
  }

  private getCachedProfile(userId: string): UserProfile | null {
    const entry = this.profileCache.get(userId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.profileCache.delete(userId);
      return null;
    }
    return entry.data;
  }

  private invalidatePatientCaches(): void {
    this.patientsCache = null;
    this.exercisesCache = null;
  }

  private invalidateCdssRulesCache(): void {
    this.cdssRulesCache = null;
  }

  private mapProfile(row: Record<string, unknown>): UserProfile {
    return {
      id: String(row.id),
      email: String(row.email || ''),
      fullName: String(row.full_name || ''),
      studentCode: row.student_code ? String(row.student_code) : null,
      className: row.class_name ? String(row.class_name) : null,
      role: (row.role as UserRole) || 'student',
      createdAt: row.created_at ? String(row.created_at) : undefined,
    };
  }

  private mapFrame(row: Record<string, unknown>): ClinicalFrame {
    return {
      frameIndex: Number(row.frame_index),
      day: String(row.day),
      hoursOffset: Number(row.hours_offset),
      sampleTime: String(row.sample_time),
      reportedTime: String(row.reported_time),
      visitTime: String(row.visit_time),
      vital: (row.vital as number[]) || [],
      labs: (row.labs as Array<number | null>) || [],
      focusValue: row.focus_value == null ? null : Number(row.focus_value),
      meds: (row.meds as ClinicalFrame['meds']) || [],
      stoppedMeds: (row.stopped_meds as string[]) || [],
      evalText: String(row.eval_text || ''),
      plan: String(row.plan || ''),
    };
  }

  private mapPatient(row: Record<string, unknown>, frames: ClinicalFrame[]): PatientRecord {
    return {
      id: String(row.id),
      caseIndex: Number(row.case_index),
      code: String(row.code),
      name: String(row.name),
      sex: String(row.sex),
      age: Number(row.age),
      weight: Number(row.weight),
      height: Number(row.height),
      dx: String(row.dx),
      allergies: String(row.allergies || ''),
      ward: String(row.ward),
      story: String(row.story || ''),
      pregnancyWeek: row.pregnancy_week == null ? null : Number(row.pregnancy_week),
      admitDate: String(row.admit_date),
      dischargeDate: row.discharge_date ? String(row.discharge_date) : null,
      isActive: Boolean(row.is_active),
      history: String(row.history || ''),
      priorMeds: String(row.prior_meds || ''),
      focusMetric: String(row.focus_metric || ''),
      focusUnit: String(row.focus_unit || ''),
      clinicalTip: String(row.clinical_tip || ''),
      defaultMeds: (row.default_meds as PatientRecord['defaultMeds']) || [],
      defaultLabs: (row.default_labs as Array<number | null>) || [],
      defaultVital: (row.default_vital as number[]) || [],
      hasPacs: Boolean(row.has_pacs),
      pacsFinding: row.pacs_finding ? String(row.pacs_finding) : null,
      pacsImageUrl: row.pacs_image_url ? String(row.pacs_image_url) : null,
      frames: frames.sort((a, b) => a.frameIndex - b.frameIndex),
    };
  }

  private mapRule(row: Record<string, unknown>): CdssRule {
    return {
      id: String(row.id),
      seedKey: row.seed_key ? String(row.seed_key) : null,
      drug: String(row.drug),
      mode: Number(row.mode),
      level: Number(row.level),
      note: String(row.note),
      conditions: (row.conditions as CdssCondition[]) || [],
      isEnabled: Boolean(row.is_enabled),
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: row.created_at ? String(row.created_at) : undefined,
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    };
  }

  private mapSubmission(
    row: Record<string, unknown>,
    patientCode?: string,
    exerciseTitle?: string,
    caseIndex?: number,
    profile?: Record<string, unknown> | null
  ): ExerciseSubmission {
    const exJoin = row.exercises as Record<string, unknown> | undefined;
    const pJoin = exJoin?.patients as Record<string, unknown> | undefined;
    const profJoin = profile || (row.profiles as Record<string, unknown> | undefined);
    return {
      id: String(row.id),
      userId: String(row.user_id),
      exerciseId: String(row.exercise_id),
      patientCode: patientCode || String(pJoin?.code || ''),
      exerciseTitle: exerciseTitle || (exJoin?.title ? String(exJoin.title) : undefined),
      caseIndex: caseIndex ?? (exJoin?.case_index != null ? Number(exJoin.case_index) : undefined),
      selfAssessmentHint: exJoin?.self_assessment_hint ? String(exJoin.self_assessment_hint) : undefined,
      studentName: String(row.student_name || ''),
      studentCode: String(row.student_code || ''),
      answer: String(row.answer || ''),
      refs: String(row.refs || ''),
      status: (row.status as SubmissionStatus) || 'draft',
      snapshot: (row.snapshot as ExerciseSubmission['snapshot']) ?? null,
      score: row.score == null ? null : Number(row.score),
      lecturerFeedback: row.lecturer_feedback ? String(row.lecturer_feedback) : null,
      gradedBy: row.graded_by ? String(row.graded_by) : null,
      submittedAt: row.submitted_at ? String(row.submitted_at) : null,
      gradedAt: row.graded_at ? String(row.graded_at) : null,
      updatedAt: String(row.updated_at),
      userEmail: profJoin?.email ? String(profJoin.email) : undefined,
      className: profJoin?.class_name ? String(profJoin.class_name) : null,
    };
  }

  private signAppToken(
    userId: string,
    role: UserRole,
    kind: 'guest' | 'lecturer'
  ): string {
    return jwt.sign({ sub: userId, role, kind }, env.jwtSecret, { expiresIn: '7d' });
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

  private async ensureAuthProfile(params: {
    email: string;
    fullName: string;
    role: UserRole;
  }): Promise<UserProfile> {
    const admin = getSupabaseAdmin();
    const emailNorm = params.email.trim().toLowerCase();

    const existing = await admin
      .from('profiles')
      .select('*')
      .eq('email', emailNorm)
      .maybeSingle();
    if (existing.error) {
      throw new AppError(500, `Kiểm tra hồ sơ: ${existing.error.message}`);
    }
    if (existing.data) {
      const profile = this.mapProfile(existing.data);
      if (params.role === 'lecturer' && profile.role !== 'lecturer' && profile.role !== 'admin') {
        const promoted = await admin
          .from('profiles')
          .update({ role: 'lecturer', updated_at: new Date().toISOString() })
          .eq('id', profile.id)
          .select('*')
          .single();
        const updated = this.mapProfile(assertDb(promoted, 'Cập nhật vai trò giảng viên'));
        this.setCachedProfile(updated);
        return updated;
      }
      this.setCachedProfile(profile);
      return profile;
    }

    const created = await admin.auth.admin.createUser({
      email: emailNorm,
      password: `${crypto.randomUUID()}Aa1!`,
      email_confirm: true,
      user_metadata: {
        full_name: params.fullName,
        role: params.role,
      },
    });
    if (created.error || !created.data.user) {
      throw new AppError(500, created.error?.message || 'Không thể khởi tạo phiên người dùng trên Supabase.');
    }

    const profRes = await admin
      .from('profiles')
      .select('*')
      .eq('id', created.data.user.id)
      .maybeSingle();
    if (profRes.data) {
      const profile = this.mapProfile(profRes.data);
      this.setCachedProfile(profile);
      return profile;
    }

    // Fallback upsert in case trigger has not completed
    const inserted = await admin
      .from('profiles')
      .upsert(
        {
          id: created.data.user.id,
          email: emailNorm,
          full_name: params.fullName,
          role: params.role,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();
    const profile = this.mapProfile(assertDb(inserted, 'Tạo hồ sơ người dùng'));
    this.setCachedProfile(profile);
    return profile;
  }

  async createOrResumeGuest(
    deviceId: string,
    role: 'student' | 'pharmacist' = 'student'
  ): Promise<AuthSessionResult> {
    const safeId = this.sanitizeDeviceId(deviceId);
    const profile = await this.ensureAuthProfile({
      email: `guest.${safeId}@guest.emr-hup.local`,
      fullName: 'Sinh viên thực hành',
      role: 'student',
    });
    const effectiveRole: 'student' | 'pharmacist' = role === 'pharmacist' ? 'pharmacist' : 'student';
    return {
      token: this.signAppToken(profile.id, effectiveRole, 'guest'),
      user: { ...profile, role: effectiveRole },
    };
  }

  async switchGuestMode(
    userId: string,
    role: 'student' | 'pharmacist'
  ): Promise<AuthSessionResult> {
    let profile = this.getCachedProfile(userId);
    if (!profile) {
      const admin = getSupabaseAdmin();
      const res = await admin.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (res.error) throw new AppError(500, res.error.message);
      if (!res.data) throw new AppError(404, 'Không tìm thấy hồ sơ người dùng.');
      profile = this.mapProfile(res.data);
      this.setCachedProfile(profile);
    }
    const effectiveRole: 'student' | 'pharmacist' = role === 'pharmacist' ? 'pharmacist' : 'student';
    return {
      token: this.signAppToken(profile.id, effectiveRole, 'guest'),
      user: { ...profile, role: effectiveRole },
    };
  }

  async loginLecturerWithPassword(password: string): Promise<AuthSessionResult> {
    if (!this.verifyPasswordExact(password, env.lecturerPassword)) {
      throw new AppError(401, 'Mật khẩu giảng viên không đúng.');
    }
    const profile = await this.ensureAuthProfile({
      email: 'lecturer@emr-hup.local',
      fullName: 'Giảng viên EMR-HUP',
      role: 'lecturer',
    });
    return {
      token: this.signAppToken(profile.id, 'lecturer', 'lecturer'),
      user: { ...profile, role: 'lecturer' },
    };
  }

  async verifyToken(token: string): Promise<UserProfile | null> {
    try {
      const payload = jwt.verify(token, env.jwtSecret) as {
        sub?: string;
        role?: UserRole;
        kind?: 'guest' | 'lecturer';
      };
      if (!payload?.sub || (payload.kind !== 'guest' && payload.kind !== 'lecturer')) {
        return null;
      }
      let profile = this.getCachedProfile(payload.sub);
      if (!profile) {
        const admin = getSupabaseAdmin();
        const profRes = await admin.from('profiles').select('*').eq('id', payload.sub).maybeSingle();
        if (profRes.error || !profRes.data) return null;
        profile = this.mapProfile(profRes.data);
        this.setCachedProfile(profile);
      }
      if (payload.kind === 'guest') {
        const guestRole: 'student' | 'pharmacist' =
          payload.role === 'pharmacist' ? 'pharmacist' : 'student';
        return { ...profile, role: guestRole };
      }
      if (!['lecturer', 'admin'].includes(profile.role)) return null;
      return profile;
    } catch {
      return null;
    }
  }

  async updateUserProfile(
    userId: string,
    patch: { fullName?: string; studentCode?: string | null; className?: string | null }
  ): Promise<UserProfile> {
    const admin = getSupabaseAdmin();
    const updateBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.fullName !== undefined) updateBody.full_name = patch.fullName.trim();
    if (patch.studentCode !== undefined) updateBody.student_code = patch.studentCode?.trim() || null;
    if (patch.className !== undefined) updateBody.class_name = patch.className?.trim() || null;
    const res = await admin.from('profiles').update(updateBody).eq('id', userId).select('*').single();
    const updated = this.mapProfile(assertDb(res, 'Cập nhật hồ sơ'));
    this.setCachedProfile(updated);
    return updated;
  }

  async getReference(): Promise<ReferenceMetadata> {
    if (!this.referencePromise) {
      this.referencePromise = (async () => {
        const admin = getSupabaseAdmin();
        const res = await admin.from('app_reference').select('value').eq('key', 'emr_reference_v1').single();
        return assertDb(res, 'Tải dữ liệu tham chiếu').value as ReferenceMetadata;
      })().catch((err) => {
        this.referencePromise = null;
        throw err;
      });
    }
    return this.referencePromise;
  }

  async getDrugClasses(): Promise<DrugClassItem[]> {
    if (!this.drugClassesPromise) {
      this.drugClassesPromise = (async () => {
        const admin = getSupabaseAdmin();
        const res = await admin.from('drug_classes').select('*').order('class_index', { ascending: true });
        return assertDb(res, 'Tải nhóm dược lý').map((r) => ({
          classIndex: Number(r.class_index),
          groupName: String(r.group_name),
          summary: String(r.summary),
        }));
      })().catch((err) => {
        this.drugClassesPromise = null;
        throw err;
      });
    }
    return this.drugClassesPromise;
  }

  async getDrugsStock(): Promise<DrugStockItem[]> {
    if (!this.drugsStockPromise) {
      this.drugsStockPromise = (async () => {
        const admin = getSupabaseAdmin();
        const all: Record<string, unknown>[] = [];
        const pageSize = 1000;
        for (let from = 0; ; from += pageSize) {
          const res = await admin
            .from('drugs_stock')
            .select('*')
            .order('stock_index', { ascending: true })
            .range(from, from + pageSize - 1);
          const chunk = assertDb(res, 'Tải kho thuốc');
          all.push(...chunk);
          if (chunk.length < pageSize) break;
        }

        const dupCounts = new Map<string, number>();
        for (const r of all) {
          const k = `${r.warehouse}:${r.service_code}`;
          dupCounts.set(k, (dupCounts.get(k) || 0) + 1);
        }

        return all.map((r) => ({
          stockIndex: Number(r.stock_index),
          serviceCode: String(r.service_code),
          brandName: String(r.brand_name),
          strength: String(r.strength || ''),
          activeIngredient: String(r.active_ingredient || ''),
          category: String(r.category || ''),
          packaging: String(r.packaging || ''),
          warehouse: String(r.warehouse || ''),
          classIndex: r.class_index == null ? null : Number(r.class_index),
          duplicateInWarehouse: (dupCounts.get(`${r.warehouse}:${r.service_code}`) || 0) > 1,
        }));
      })().catch((err) => {
        this.drugsStockPromise = null;
        throw err;
      });
    }
    return this.drugsStockPromise;
  }

  async getPatients(): Promise<PatientRecord[]> {
    if (this.patientsCache && Date.now() < this.patientsCache.expiresAt) {
      return this.patientsCache.data;
    }
    if (!this.patientsInFlight) {
      this.patientsInFlight = (async () => {
        const admin = getSupabaseAdmin();
        const [pRes, fRes] = await Promise.all([
          admin.from('patients').select('*').order('case_index', { ascending: true }),
          admin.from('clinical_frames').select('*').order('frame_index', { ascending: true }),
        ]);
        const patientsRows = assertDb(pRes, 'Tải bệnh án');
        const framesRows = assertDb(fRes, 'Tải mốc lâm sàng');

        const framesByPatient = new Map<string, ClinicalFrame[]>();
        for (const fr of framesRows) {
          const pid = String(fr.patient_id);
          const list = framesByPatient.get(pid) || [];
          list.push(this.mapFrame(fr));
          framesByPatient.set(pid, list);
        }
        const data = patientsRows.map((p) => this.mapPatient(p, framesByPatient.get(String(p.id)) || []));
        this.patientsCache = { data, expiresAt: Date.now() + SupabaseRepository.SEMI_STATIC_TTL_MS };
        return data;
      })().finally(() => {
        this.patientsInFlight = null;
      });
    }
    return this.patientsInFlight;
  }

  async getPatientByCode(code: string): Promise<PatientRecord | null> {
    const normalized = code.toUpperCase();
    const patients = await this.getPatients();
    return patients.find((p) => p.code.toUpperCase() === normalized) || null;
  }

  private normalizeFrames(frames: ClinicalFrame[]): ClinicalFrame[] {
    const parseMs = (f: ClinicalFrame) => {
      const hhmm = (f.sampleTime || '08:00').slice(0, 5);
      const t = Date.parse(`${f.day}T${hhmm}:00Z`);
      return Number.isNaN(t) ? 0 : t;
    };
    const baseMs = frames.length ? parseMs(frames[0]) : 0;
    return frames.map((f, idx) => {
      const diffHours = baseMs ? Math.max(0, Math.round((parseMs(f) - baseMs) / 3600000)) : idx * 24;
      return {
        ...f,
        frameIndex: idx,
        hoursOffset: idx === 0 ? 0 : diffHours,
      };
    });
  }

  async createPatientCase(
    input: CreatePatientCaseInput
  ): Promise<{ patient: PatientRecord; exercise: ExerciseItem }> {
    const admin = getSupabaseAdmin();
    const existingRes = await admin
      .from('patients')
      .select('case_index, code')
      .order('case_index', { ascending: false });
    const existingRows = assertDb(existingRes, 'Kiểm tra danh sách mã bệnh án');
    const maxIndex = existingRows.reduce((m, r) => Math.max(m, Number(r.case_index)), -1);
    const nextIndex = maxIndex + 1;
    const code = (input.code?.trim() || `BA-26${String(nextIndex + 1).padStart(3, '0')}`).toUpperCase();

    if (existingRows.some((r) => String(r.code).toUpperCase() === code)) {
      throw new AppError(409, `Mã bệnh án ${code} đã tồn tại.`);
    }

    const fallbackVital = input.defaultVital?.length === 5 ? input.defaultVital : [120, 80, 76, 98, 36.7];
    const fallbackLabs = input.defaultLabs?.length === 6 ? input.defaultLabs : [4.2, 80, 5.2, 138, 1.2, null];
    const fallbackMeds = input.defaultMeds ? input.defaultMeds : [];

    const rawFrames: ClinicalFrame[] =
      input.frames && input.frames.length > 0
        ? input.frames
        : [
            {
              frameIndex: 0,
              day: input.admitDate,
              hoursOffset: 0,
              sampleTime: '08:00',
              reportedTime: '08:45',
              visitTime: '09:00',
              vital: fallbackVital,
              labs: fallbackLabs,
              focusValue: null,
              meds: fallbackMeds,
              stoppedMeds: [],
              evalText: input.story || 'Tiếp nhận bệnh nhân mới.',
              plan: 'Theo dõi diễn biến và đánh giá chỉ định thuốc.',
            },
          ];
    const framesInput = this.normalizeFrames(rawFrames);
    const lastFrame = framesInput[framesInput.length - 1];

    const pInsert = await admin
      .from('patients')
      .insert({
        case_index: nextIndex,
        code,
        name: input.name.trim(),
        sex: input.sex,
        age: Number(input.age),
        weight: Number(input.weight),
        height: Number(input.height),
        dx: input.dx.trim(),
        allergies: (input.allergies || '').trim(),
        ward: input.ward.trim(),
        story: (input.story || framesInput[0].evalText || '').trim(),
        pregnancy_week: input.pregnancyWeek ?? null,
        admit_date: input.admitDate,
        discharge_date: input.dischargeDate || null,
        is_active: !input.dischargeDate,
        history: (input.history || '').trim(),
        prior_meds: (input.priorMeds || '').trim(),
        focus_metric: (input.focusMetric || 'Creatinin').trim(),
        focus_unit: (input.focusUnit || 'µmol/L').trim(),
        clinical_tip: (input.clinicalTip || '').trim(),
        default_meds: lastFrame.meds,
        default_labs: lastFrame.labs,
        default_vital: lastFrame.vital,
        has_pacs: Boolean(input.hasPacs),
        pacs_finding: input.pacsFinding ?? null,
        pacs_image_url: input.pacsImageUrl ?? null,
      })
      .select('*')
      .single();
    const pRow = assertDb(pInsert, 'Tạo bệnh án');

    const fInsert = await admin
      .from('clinical_frames')
      .insert(
        framesInput.map((f) => ({
          patient_id: pRow.id,
          frame_index: f.frameIndex,
          day: f.day,
          hours_offset: f.hoursOffset,
          sample_time: f.sampleTime,
          reported_time: f.reportedTime,
          visit_time: f.visitTime,
          vital: f.vital,
          labs: f.labs,
          focus_value: f.focusValue,
          meds: f.meds,
          stopped_meds: f.stoppedMeds,
          eval_text: f.evalText,
          plan: f.plan,
        }))
      )
      .select('*');
    const frameRows = assertDb(fInsert, 'Tạo mốc lâm sàng');

    const exInsert = await admin
      .from('exercises')
      .insert({
        patient_id: pRow.id,
        case_index: nextIndex,
        title: input.exercise?.title?.trim() || `Rà soát ca lâm sàng ${pRow.name}`,
        prompt:
          input.exercise?.prompt?.trim() ||
          'Đối chiếu bệnh sử, xét nghiệm và đơn thuốc của bệnh nhân để nhận xét tính hợp lý và an toàn dùng thuốc.',
        self_assessment_hint: input.exercise?.selfAssessmentHint?.trim() || '',
        demo_drug: input.exercise?.demoDrug?.trim() || null,
        source_note: input.exercise?.sourceNote?.trim() || null,
      })
      .select('*')
      .single();
    const exRow = assertDb(exInsert, 'Tạo bài tập');
    this.invalidatePatientCaches();

    return {
      patient: this.mapPatient(pRow, frameRows.map((r) => this.mapFrame(r))),
      exercise: {
        id: String(exRow.id),
        patientId: String(exRow.patient_id),
        patientCode: code,
        caseIndex: Number(exRow.case_index),
        title: String(exRow.title),
        prompt: String(exRow.prompt),
        selfAssessmentHint: String(exRow.self_assessment_hint || ''),
        demoDrug: exRow.demo_drug ? String(exRow.demo_drug) : null,
        sourceNote: exRow.source_note ? String(exRow.source_note) : null,
      },
    };
  }

  async updatePatientCase(
    code: string,
    patch: UpdatePatientCaseInput
  ): Promise<{ patient: PatientRecord; exercise: ExerciseItem } | null> {
    const admin = getSupabaseAdmin();
    const existing = await this.getPatientByCode(code);
    if (!existing) return null;

    const pBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) pBody.name = patch.name.trim();
    if (patch.sex !== undefined) pBody.sex = patch.sex;
    if (patch.age !== undefined) pBody.age = Number(patch.age);
    if (patch.weight !== undefined) pBody.weight = Number(patch.weight);
    if (patch.height !== undefined) pBody.height = Number(patch.height);
    if (patch.dx !== undefined) pBody.dx = patch.dx.trim();
    if (patch.allergies !== undefined) pBody.allergies = patch.allergies.trim();
    if (patch.ward !== undefined) pBody.ward = patch.ward.trim();
    if (patch.story !== undefined) pBody.story = patch.story.trim();
    if ('pregnancyWeek' in patch) pBody.pregnancy_week = patch.pregnancyWeek ?? null;
    if (patch.admitDate !== undefined) pBody.admit_date = patch.admitDate;
    if ('dischargeDate' in patch) {
      pBody.discharge_date = patch.dischargeDate || null;
      pBody.is_active = !patch.dischargeDate;
    }
    if (patch.history !== undefined) pBody.history = patch.history.trim();
    if (patch.priorMeds !== undefined) pBody.prior_meds = patch.priorMeds.trim();
    if (patch.focusMetric !== undefined) pBody.focus_metric = patch.focusMetric.trim();
    if (patch.focusUnit !== undefined) pBody.focus_unit = patch.focusUnit.trim();
    if (patch.clinicalTip !== undefined) pBody.clinical_tip = patch.clinicalTip.trim();
    if (patch.defaultMeds !== undefined) pBody.default_meds = patch.defaultMeds;
    if (patch.defaultLabs !== undefined) pBody.default_labs = patch.defaultLabs;
    if (patch.defaultVital !== undefined) pBody.default_vital = patch.defaultVital;
    if (patch.hasPacs !== undefined) pBody.has_pacs = Boolean(patch.hasPacs);
    if ('pacsFinding' in patch) pBody.pacs_finding = patch.pacsFinding ?? null;
    if ('pacsImageUrl' in patch) pBody.pacs_image_url = patch.pacsImageUrl ?? null;

    const normalizedFrames =
      patch.frames && patch.frames.length > 0 ? this.normalizeFrames(patch.frames) : null;
    if (normalizedFrames) {
      const lastFrame = normalizedFrames[normalizedFrames.length - 1];
      pBody.default_vital = lastFrame.vital;
      pBody.default_labs = lastFrame.labs;
      pBody.default_meds = lastFrame.meds;
    }

    const pUpd = await admin.from('patients').update(pBody).eq('id', existing.id).select('*').single();
    const pRow = assertDb(pUpd, 'Cập nhật bệnh án');

    if (normalizedFrames) {
      const delRes = await admin.from('clinical_frames').delete().eq('patient_id', existing.id);
      if (delRes.error) throw new AppError(500, `Cập nhật mốc lâm sàng: ${delRes.error.message}`);
      const fIns = await admin
        .from('clinical_frames')
        .insert(
          normalizedFrames.map((f) => ({
            patient_id: existing.id,
            frame_index: f.frameIndex,
            day: f.day,
            hours_offset: f.hoursOffset,
            sample_time: f.sampleTime,
            reported_time: f.reportedTime,
            visit_time: f.visitTime,
            vital: f.vital,
            labs: f.labs,
            focus_value: f.focusValue,
            meds: f.meds,
            stopped_meds: f.stoppedMeds,
            eval_text: f.evalText,
            plan: f.plan,
          }))
        )
        .select('*');
      assertDb(fIns, 'Lưu mốc lâm sàng');
    } else if (existing.frames.length > 0) {
      const lastFrame = existing.frames[existing.frames.length - 1];
      const fUpd = await admin
        .from('clinical_frames')
        .update({
          vital: pRow.default_vital,
          labs: pRow.default_labs,
          meds: pRow.default_meds,
          eval_text: pRow.story || lastFrame.evalText,
        })
        .eq('patient_id', existing.id)
        .eq('frame_index', lastFrame.frameIndex);
      if (fUpd.error) throw new AppError(500, `Cập nhật mốc cuối: ${fUpd.error.message}`);
    }

    if (patch.exercise) {
      const exBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.exercise.title !== undefined) exBody.title = patch.exercise.title.trim();
      if (patch.exercise.prompt !== undefined) exBody.prompt = patch.exercise.prompt.trim();
      if (patch.exercise.selfAssessmentHint !== undefined) {
        exBody.self_assessment_hint = patch.exercise.selfAssessmentHint.trim();
      }
      if ('demoDrug' in patch.exercise) exBody.demo_drug = patch.exercise.demoDrug?.trim() || null;
      if ('sourceNote' in patch.exercise) exBody.source_note = patch.exercise.sourceNote?.trim() || null;
      const exUpd = await admin.from('exercises').update(exBody).eq('patient_id', existing.id);
      if (exUpd.error) throw new AppError(500, `Cập nhật bài tập: ${exUpd.error.message}`);
    }

    this.invalidatePatientCaches();
    const updatedPatient = (await this.getPatientByCode(code))!;
    const updatedEx = (await this.getExerciseByPatientCode(code))!;
    return { patient: updatedPatient, exercise: updatedEx };
  }

  async deletePatientCase(code: string): Promise<boolean> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('patients').delete().eq('code', code.toUpperCase()).select('id');
    const deleted = assertDb(res, 'Xóa bệnh án');
    if (deleted.length > 0) this.invalidatePatientCaches();
    return deleted.length > 0;
  }

  async getPracticeState(userId: string, patientId: string): Promise<PracticeState | null> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('student_practice_states')
      .select('*, patients(code)')
      .eq('user_id', userId)
      .eq('patient_id', patientId)
      .maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    if (!res.data) return null;
    const pJoin = res.data.patients as Record<string, unknown> | undefined;
    return {
      userId: String(res.data.user_id),
      patientId: String(res.data.patient_id),
      patientCode: String(pJoin?.code || ''),
      practiceFrameIndex:
        res.data.practice_frame_index == null ? null : Number(res.data.practice_frame_index),
      profileOverride: (res.data.profile_override as PracticeState['profileOverride']) ?? null,
      meds: (res.data.meds as PracticeState['meds']) || [],
      labs: (res.data.labs as Array<number | null>) || [],
      vital: (res.data.vital as number[]) || [],
      notes: (res.data.notes as PracticeState['notes']) || [],
      updatedAt: String(res.data.updated_at),
    };
  }

  async upsertPracticeState(state: PracticeState): Promise<PracticeState> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('student_practice_states')
      .upsert(
        {
          user_id: state.userId,
          patient_id: state.patientId,
          practice_frame_index: state.practiceFrameIndex,
          profile_override: state.profileOverride,
          meds: state.meds,
          labs: state.labs,
          vital: state.vital,
          notes: state.notes,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,patient_id' }
      )
      .select('*')
      .single();
    const saved = assertDb(res, 'Lưu trạng thái thực hành');
    return { ...state, updatedAt: String(saved.updated_at) };
  }

  async deletePracticeState(userId: string, patientId: string): Promise<void> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('student_practice_states')
      .delete()
      .eq('user_id', userId)
      .eq('patient_id', patientId);
    if (res.error) throw new AppError(500, `Xóa trạng thái thực hành: ${res.error.message}`);
  }

  async getCdssRules(): Promise<CdssRule[]> {
    if (this.cdssRulesCache && Date.now() < this.cdssRulesCache.expiresAt) {
      return this.cdssRulesCache.data;
    }
    if (!this.cdssRulesInFlight) {
      this.cdssRulesInFlight = (async () => {
        const admin = getSupabaseAdmin();
        const res = await admin.from('cdss_rules').select('*').order('created_at', { ascending: false });
        const data = assertDb(res, 'Tải quy tắc CDSS').map((r) => this.mapRule(r));
        this.cdssRulesCache = { data, expiresAt: Date.now() + SupabaseRepository.SEMI_STATIC_TTL_MS };
        return data;
      })().finally(() => {
        this.cdssRulesInFlight = null;
      });
    }
    return this.cdssRulesInFlight;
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
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('cdss_rules')
      .insert({
        drug: input.drug,
        mode: input.mode,
        level: input.level,
        note: input.note,
        conditions: input.conditions,
        is_enabled: input.isEnabled,
        created_by: input.createdBy,
      })
      .select('*')
      .single();
    this.invalidateCdssRulesCache();
    return this.mapRule(assertDb(res, 'Tạo quy tắc CDSS'));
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
    const admin = getSupabaseAdmin();
    const body: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.drug !== undefined) body.drug = patch.drug;
    if (patch.mode !== undefined) body.mode = patch.mode;
    if (patch.level !== undefined) body.level = patch.level;
    if (patch.note !== undefined) body.note = patch.note;
    if (patch.conditions !== undefined) body.conditions = patch.conditions;
    if (patch.isEnabled !== undefined) body.is_enabled = patch.isEnabled;

    const res = await admin.from('cdss_rules').update(body).eq('id', id).select('*').maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    if (res.data) this.invalidateCdssRulesCache();
    return res.data ? this.mapRule(res.data) : null;
  }

  async deleteCdssRule(id: string): Promise<boolean> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('cdss_rules').delete().eq('id', id).select('id');
    const deleted = assertDb(res, 'Xóa quy tắc CDSS');
    if (deleted.length > 0) this.invalidateCdssRulesCache();
    return deleted.length > 0;
  }

  async appendCdssLogs(entries: Array<Omit<CdssLogItem, 'id' | 'createdAt'>>): Promise<CdssLogItem[]> {
    if (!entries.length) return [];
    const admin = getSupabaseAdmin();
    const rows = entries.map((e) => ({
      user_id: e.userId,
      actor_name: e.actorName,
      patient_id: e.patientId,
      patient_code: e.patientCode,
      patient_name: e.patientName,
      ward: e.ward,
      context_snapshot: e.contextSnapshot,
      order_summary: e.orderSummary,
      rule_snapshot: e.ruleSnapshot,
      action: e.action,
      reason: e.reason,
    }));
    const res = await admin.from('cdss_logs').insert(rows).select('*');
    return assertDb(res, 'Ghi lịch sử CDSS').map((r) => ({
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : null,
      actorName: String(r.actor_name || ''),
      patientId: r.patient_id ? String(r.patient_id) : null,
      patientCode: String(r.patient_code),
      patientName: String(r.patient_name),
      ward: String(r.ward || ''),
      contextSnapshot: String(r.context_snapshot || ''),
      orderSummary: String(r.order_summary || ''),
      ruleSnapshot: r.rule_snapshot as CdssLogItem['ruleSnapshot'],
      action: String(r.action),
      reason: String(r.reason || ''),
      createdAt: String(r.created_at),
    }));
  }

  async getCdssLogs(filter?: { userId?: string }): Promise<CdssLogItem[]> {
    const admin = getSupabaseAdmin();
    let q = admin.from('cdss_logs').select('*').order('created_at', { ascending: false }).limit(500);
    if (filter?.userId) q = q.eq('user_id', filter.userId);
    const res = await q;
    return assertDb(res, 'Tải lịch sử CDSS').map((r) => ({
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : null,
      actorName: String(r.actor_name || ''),
      patientId: r.patient_id ? String(r.patient_id) : null,
      patientCode: String(r.patient_code),
      patientName: String(r.patient_name),
      ward: String(r.ward || ''),
      contextSnapshot: String(r.context_snapshot || ''),
      orderSummary: String(r.order_summary || ''),
      ruleSnapshot: r.rule_snapshot as CdssLogItem['ruleSnapshot'],
      action: String(r.action),
      reason: String(r.reason || ''),
      createdAt: String(r.created_at),
    }));
  }

  async clearCdssLogs(): Promise<number> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('cdss_logs')
      .delete()
      .not('id', 'is', null)
      .select('id');
    if (res.error) throw new AppError(500, `Xóa lịch sử CDSS: ${res.error.message}`);
    return (res.data || []).length;
  }

  async getExercises(): Promise<ExerciseItem[]> {
    if (this.exercisesCache && Date.now() < this.exercisesCache.expiresAt) {
      return this.exercisesCache.data;
    }
    if (!this.exercisesInFlight) {
      this.exercisesInFlight = (async () => {
        const admin = getSupabaseAdmin();
        const res = await admin
          .from('exercises')
          .select('*, patients(code)')
          .order('case_index', { ascending: true });
        const data = assertDb(res, 'Tải bài tập').map((r) => {
          const pJoin = r.patients as Record<string, unknown> | undefined;
          return {
            id: String(r.id),
            patientId: String(r.patient_id),
            patientCode: String(pJoin?.code || ''),
            caseIndex: Number(r.case_index),
            title: String(r.title),
            prompt: String(r.prompt),
            selfAssessmentHint: String(r.self_assessment_hint || ''),
            demoDrug: r.demo_drug ? String(r.demo_drug) : null,
            sourceNote: r.source_note ? String(r.source_note) : null,
          };
        });
        this.exercisesCache = { data, expiresAt: Date.now() + SupabaseRepository.SEMI_STATIC_TTL_MS };
        return data;
      })().finally(() => {
        this.exercisesInFlight = null;
      });
    }
    return this.exercisesInFlight;
  }

  async getExerciseByPatientCode(patientCode: string): Promise<ExerciseItem | null> {
    const normalized = patientCode.toUpperCase();
    const exercises = await this.getExercises();
    return exercises.find((e) => e.patientCode.toUpperCase() === normalized) || null;
  }

  async getSubmission(userId: string, exerciseId: string): Promise<ExerciseSubmission | null> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, patients(code)), profiles!exercise_submissions_user_id_fkey(email, class_name)')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
      .maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    return res.data ? this.mapSubmission(res.data) : null;
  }

  async getSubmissionsByUser(userId: string): Promise<ExerciseSubmission[]> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, patients(code)), profiles!exercise_submissions_user_id_fkey(email, class_name)')
      .eq('user_id', userId);
    return assertDb(res, 'Tải bài nộp của sinh viên').map((r) => this.mapSubmission(r));
  }

  async getAllSubmissions(): Promise<ExerciseSubmission[]> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, self_assessment_hint, patients(code)), profiles!exercise_submissions_user_id_fkey(email, class_name)')
      .order('updated_at', { ascending: false });
    return assertDb(res, 'Tải tất cả bài nộp').map((r) => this.mapSubmission(r));
  }

  async getSubmissionById(id: string): Promise<ExerciseSubmission | null> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, patients(code)), profiles!exercise_submissions_user_id_fkey(email, class_name)')
      .eq('id', id)
      .maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    return res.data ? this.mapSubmission(res.data) : null;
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
    const admin = getSupabaseAdmin();
    const body: Record<string, unknown> = {
      user_id: input.userId,
      exercise_id: input.exerciseId,
      student_name: input.studentName,
      student_code: input.studentCode,
      answer: input.answer,
      refs: input.refs,
      status: input.status,
      updated_at: new Date().toISOString(),
    };
    if (input.snapshot !== undefined) body.snapshot = input.snapshot;
    if (input.submittedAt !== undefined) body.submitted_at = input.submittedAt;

    const res = await admin
      .from('exercise_submissions')
      .upsert(body, { onConflict: 'user_id,exercise_id' })
      .select('*, exercises(title, case_index, patients(code)), profiles!exercise_submissions_user_id_fkey(email, class_name)')
      .single();
    return this.mapSubmission(assertDb(res, 'Lưu bài nộp'), input.patientCode);
  }

  async deleteSubmission(userId: string, exerciseId: string): Promise<void> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .delete()
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId);
    if (res.error) throw new AppError(500, `Xóa bài nộp: ${res.error.message}`);
  }

  async deleteSubmissionById(id: string): Promise<boolean> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('exercise_submissions').delete().eq('id', id).select('id');
    if (res.error) throw new AppError(500, `Xóa bài nộp: ${res.error.message}`);
    return (res.data || []).length > 0;
  }

  async deleteSubmissionsBulk(filter: {
    scope: 'graded' | 'draft' | 'all';
    className?: string;
    patientCode?: string;
  }): Promise<number> {
    const admin = getSupabaseAdmin();
    const all = await this.getAllSubmissions();
    const targetIds = all
      .filter((s) => {
        if (filter.scope === 'graded' && s.status !== 'graded') return false;
        if (filter.scope === 'draft' && s.status !== 'draft') return false;
        if (filter.className && s.className !== filter.className) return false;
        if (filter.patientCode && s.patientCode !== filter.patientCode.toUpperCase()) return false;
        return true;
      })
      .map((s) => s.id);
    if (!targetIds.length) return 0;
    const res = await admin
      .from('exercise_submissions')
      .delete()
      .in('id', targetIds)
      .select('id');
    if (res.error) throw new AppError(500, `Xóa bài nộp hàng loạt: ${res.error.message}`);
    return (res.data || []).length;
  }

  async gradeSubmission(
    id: string,
    input: { score: number; lecturerFeedback: string; gradedBy: string }
  ): Promise<ExerciseSubmission | null> {
    const admin = getSupabaseAdmin();
    const now = new Date().toISOString();
    const res = await admin
      .from('exercise_submissions')
      .update({
        score: input.score,
        lecturer_feedback: input.lecturerFeedback,
        graded_by: input.gradedBy,
        status: 'graded',
        graded_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .select('*, exercises(title, case_index, patients(code)), profiles!exercise_submissions_user_id_fkey(email, class_name)')
      .maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    return res.data ? this.mapSubmission(res.data) : null;
  }
}
