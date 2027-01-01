import { getSupabaseAdmin, getSupabaseAuthClient } from '../config/supabase';
import { AppError } from './local-repository';
import { AuthSessionResult, EmrRepository } from './repository';
import {
  CdssCondition,
  CdssLogItem,
  CdssRule,
  ClinicalFrame,
  DrugClassItem,
  DrugStockItem,
  ExerciseItem,
  ExerciseSubmission,
  PatientRecord,
  PracticeState,
  ReferenceMetadata,
  SubmissionStatus,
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

  async registerUser(input: {
    email: string;
    password: string;
    fullName: string;
    studentCode?: string | null;
    className?: string | null;
    role: UserRole;
  }): Promise<AuthSessionResult> {
    const admin = getSupabaseAdmin();
    const authClient = getSupabaseAuthClient();

    const created = await admin.auth.admin.createUser({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.fullName.trim(),
        student_code: input.studentCode?.trim() || '',
        class_name: input.className?.trim() || '',
        role: input.role,
      },
    });
    if (created.error || !created.data.user) {
      const msg = created.error?.message || 'Không thể đăng ký tài khoản.';
      throw new AppError(msg.toLowerCase().includes('already') ? 409 : 400, msg);
    }

    const signed = await authClient.auth.signInWithPassword({
      email: input.email.trim().toLowerCase(),
      password: input.password,
    });
    if (signed.error || !signed.data.session) {
      throw new AppError(500, signed.error?.message || 'Đăng ký thành công nhưng chưa tạo được phiên đăng nhập.');
    }

    const profRes = await admin.from('profiles').select('*').eq('id', created.data.user.id).single();
    const profile = this.mapProfile(assertDb(profRes, 'Tải hồ sơ người dùng'));
    return { token: signed.data.session.access_token, user: profile };
  }

  async loginUser(email: string, password: string): Promise<AuthSessionResult> {
    const authClient = getSupabaseAuthClient();
    const admin = getSupabaseAdmin();

    const signed = await authClient.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (signed.error || !signed.data.session || !signed.data.user) {
      throw new AppError(401, 'Email hoặc mật khẩu không đúng.');
    }
    const profRes = await admin.from('profiles').select('*').eq('id', signed.data.user.id).single();
    const profile = this.mapProfile(assertDb(profRes, 'Tải hồ sơ người dùng'));
    return { token: signed.data.session.access_token, user: profile };
  }

  async verifyToken(token: string): Promise<UserProfile | null> {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return null;
    const profRes = await admin.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
    if (profRes.error || !profRes.data) return null;
    return this.mapProfile(profRes.data);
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
    return this.mapProfile(assertDb(res, 'Cập nhật hồ sơ'));
  }

  async listProfiles(): Promise<UserProfile[]> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('profiles').select('*').order('created_at', { ascending: false });
    return assertDb(res, 'Danh sách người dùng').map((r) => this.mapProfile(r));
  }

  async getReference(): Promise<ReferenceMetadata> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('app_reference').select('value').eq('key', 'emr_reference_v1').single();
    return assertDb(res, 'Tải dữ liệu tham chiếu').value as ReferenceMetadata;
  }

  async getDrugClasses(): Promise<DrugClassItem[]> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('drug_classes').select('*').order('class_index', { ascending: true });
    return assertDb(res, 'Tải nhóm dược lý').map((r) => ({
      classIndex: Number(r.class_index),
      groupName: String(r.group_name),
      summary: String(r.summary),
    }));
  }

  async getDrugsStock(): Promise<DrugStockItem[]> {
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
  }

  async getPatients(): Promise<PatientRecord[]> {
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
    return patientsRows.map((p) => this.mapPatient(p, framesByPatient.get(String(p.id)) || []));
  }

  async getPatientByCode(code: string): Promise<PatientRecord | null> {
    const admin = getSupabaseAdmin();
    const pRes = await admin.from('patients').select('*').eq('code', code.toUpperCase()).maybeSingle();
    if (pRes.error) throw new AppError(500, pRes.error.message);
    if (!pRes.data) return null;
    const fRes = await admin
      .from('clinical_frames')
      .select('*')
      .eq('patient_id', pRes.data.id)
      .order('frame_index', { ascending: true });
    const frames = assertDb(fRes, 'Tải mốc lâm sàng').map((r) => this.mapFrame(r));
    return this.mapPatient(pRes.data, frames);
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
    const admin = getSupabaseAdmin();
    const res = await admin.from('cdss_rules').select('*').order('created_at', { ascending: false });
    return assertDb(res, 'Tải quy tắc CDSS').map((r) => this.mapRule(r));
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
    return res.data ? this.mapRule(res.data) : null;
  }

  async deleteCdssRule(id: string): Promise<boolean> {
    const admin = getSupabaseAdmin();
    const res = await admin.from('cdss_rules').delete().eq('id', id).select('id');
    const deleted = assertDb(res, 'Xóa quy tắc CDSS');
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

  async getExercises(): Promise<ExerciseItem[]> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercises')
      .select('*, patients(code)')
      .order('case_index', { ascending: true });
    return assertDb(res, 'Tải bài tập').map((r) => {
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
  }

  async getExerciseByPatientCode(patientCode: string): Promise<ExerciseItem | null> {
    const admin = getSupabaseAdmin();
    const patient = await this.getPatientByCode(patientCode);
    if (!patient) return null;
    const res = await admin.from('exercises').select('*').eq('patient_id', patient.id).maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    if (!res.data) return null;
    return {
      id: String(res.data.id),
      patientId: String(res.data.patient_id),
      patientCode: patient.code,
      caseIndex: Number(res.data.case_index),
      title: String(res.data.title),
      prompt: String(res.data.prompt),
      selfAssessmentHint: String(res.data.self_assessment_hint || ''),
      demoDrug: res.data.demo_drug ? String(res.data.demo_drug) : null,
      sourceNote: res.data.source_note ? String(res.data.source_note) : null,
    };
  }

  async getSubmission(userId: string, exerciseId: string): Promise<ExerciseSubmission | null> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, patients(code)), profiles(email, class_name)')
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
      .select('*, exercises(title, case_index, patients(code)), profiles(email, class_name)')
      .eq('user_id', userId);
    return assertDb(res, 'Tải bài nộp của sinh viên').map((r) => this.mapSubmission(r));
  }

  async getAllSubmissions(): Promise<ExerciseSubmission[]> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, patients(code)), profiles(email, class_name)')
      .order('updated_at', { ascending: false });
    return assertDb(res, 'Tải tất cả bài nộp').map((r) => this.mapSubmission(r));
  }

  async getSubmissionById(id: string): Promise<ExerciseSubmission | null> {
    const admin = getSupabaseAdmin();
    const res = await admin
      .from('exercise_submissions')
      .select('*, exercises(title, case_index, patients(code)), profiles(email, class_name)')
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
      .select('*, exercises(title, case_index, patients(code)), profiles(email, class_name)')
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
      .select('*, exercises(title, case_index, patients(code)), profiles(email, class_name)')
      .maybeSingle();
    if (res.error) throw new AppError(500, res.error.message);
    return res.data ? this.mapSubmission(res.data) : null;
  }
}
