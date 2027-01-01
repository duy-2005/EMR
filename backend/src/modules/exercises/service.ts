import { z } from 'zod';
import {
  formatDateVi,
  TESTS,
  UNITS,
  VIT_NAMES,
  VIT_UNITS,
  formatVitalValue,
} from '../../shared/clinical-math';
import { buildEffectivePatientState } from '../../shared/effective-state';
import { AppError } from '../../shared/local-repository';
import { EmrRepository } from '../../shared/repository';
import { ExerciseSnapshot, SubmissionStatus, UserProfile } from '../../shared/types';

export const draftSchema = z.object({
  studentName: z.string().max(120).optional().default(''),
  studentCode: z.string().max(40).optional().default(''),
  className: z.string().max(80).optional().default(''),
  answer: z.string().max(10000).optional().default(''),
  refs: z.string().max(5000).optional().default(''),
});

export const submitSchema = z.object({
  studentName: z.string().max(120).optional().default(''),
  studentCode: z.string().max(40).optional().default(''),
  className: z.string().max(80).optional().default(''),
  answer: z.string().trim().min(1, 'Vui lòng nhập nhận xét của sinh viên.').max(10000),
  refs: z.string().trim().min(1, 'Vui lòng nhập nguồn đã tra cứu.').max(5000),
});

export function createExercisesService(repo: EmrRepository) {
  function canSeeHint(user: UserProfile, status: SubmissionStatus | 'not_started') {
    if (['lecturer', 'admin'].includes(user.role)) return true;
    return status === 'submitted' || status === 'graded';
  }

  return {
    async listForUser(user: UserProfile) {
      const [exercises, patients, submissions] = await Promise.all([
        repo.getExercises(),
        repo.getPatients(),
        repo.getSubmissionsByUser(user.id),
      ]);
      const patientByCode = new Map(patients.map((p) => [p.code, p]));
      const subByExId = new Map(submissions.map((s) => [s.exerciseId, s]));

      const items = exercises.map((ex) => {
        const patient = patientByCode.get(ex.patientCode);
        const sub = subByExId.get(ex.id) || null;
        const status: SubmissionStatus | 'not_started' = sub?.status ?? 'not_started';
        return {
          id: ex.id,
          patientCode: ex.patientCode,
          patientName: patient?.name || '',
          ward: patient?.ward || '',
          isActive: patient?.isActive ?? false,
          caseIndex: ex.caseIndex,
          title: ex.title,
          prompt: ex.prompt,
          demoDrug: ex.demoDrug,
          sourceNote: ex.sourceNote,
          status,
          score: sub?.score ?? null,
          lecturerFeedback: sub?.lecturerFeedback ?? null,
          submittedAt: sub?.submittedAt ?? null,
          updatedAt: sub?.updatedAt ?? null,
        };
      });

      const submittedCount = items.filter(
        (i) => i.status === 'submitted' || i.status === 'graded'
      ).length;
      const gradedCount = items.filter((i) => i.status === 'graded').length;
      const draftCount = items.filter((i) => i.status === 'draft').length;

      return {
        total: items.length,
        submittedCount,
        gradedCount,
        draftCount,
        items,
      };
    },

    async getByPatientCode(user: UserProfile, patientCode: string) {
      const [exercise, patient] = await Promise.all([
        repo.getExerciseByPatientCode(patientCode),
        repo.getPatientByCode(patientCode),
      ]);
      if (!exercise || !patient) {
        throw new AppError(404, `Không tìm thấy bài tập cho ca ${patientCode}.`);
      }
      const submission = await repo.getSubmission(user.id, exercise.id);
      const status: SubmissionStatus | 'not_started' = submission?.status ?? 'not_started';
      const hintVisible = canSeeHint(user, status);

      return {
        exercise: {
          ...exercise,
          selfAssessmentHint: hintVisible ? exercise.selfAssessmentHint : null,
          hintLocked: !hintVisible,
        },
        submission,
        patientSummary: {
          code: patient.code,
          name: patient.name,
          ward: patient.ward,
          isActive: patient.isActive,
          dischargeDate: patient.dischargeDate,
        },
      };
    },

    async saveDraft(
      user: UserProfile,
      patientCode: string,
      input: z.infer<typeof draftSchema>
    ) {
      const exercise = await repo.getExerciseByPatientCode(patientCode);
      if (!exercise) throw new AppError(404, `Không tìm thấy bài tập cho ca ${patientCode}.`);

      if (user.role === 'student' && (input.studentName.trim() || input.studentCode.trim() || input.className.trim())) {
        await repo.updateUserProfile(user.id, {
          ...(input.studentName.trim() ? { fullName: input.studentName.trim() } : {}),
          ...(input.studentCode.trim() ? { studentCode: input.studentCode.trim() } : {}),
          ...(input.className.trim() ? { className: input.className.trim() } : {}),
        }).catch(() => {});
      }

      const submission = await repo.upsertSubmission({
        userId: user.id,
        exerciseId: exercise.id,
        patientCode: exercise.patientCode,
        studentName: input.studentName || user.fullName,
        studentCode: input.studentCode || user.studentCode || '',
        answer: input.answer,
        refs: input.refs,
        status: 'draft',
        snapshot: null,
      });

      return { submission };
    },

    async submit(
      user: UserProfile,
      patientCode: string,
      input: z.infer<typeof submitSchema>
    ) {
      const [exercise, patient] = await Promise.all([
        repo.getExerciseByPatientCode(patientCode),
        repo.getPatientByCode(patientCode),
      ]);
      if (!exercise || !patient) {
        throw new AppError(404, `Không tìm thấy bài tập cho ca ${patientCode}.`);
      }

      const [practiceState, userCdssLogs] = await Promise.all([
        repo.getPracticeState(user.id, patient.id),
        repo.getCdssLogs({ userId: user.id }),
      ]);
      const eff = buildEffectivePatientState(patient, practiceState);
      const latestFrame = eff.visibleFrames[eff.visibleFrames.length - 1];
      const when = `${eff.effective.isPractice ? 'Bản thực hành' : 'Hồ sơ chính'} · ${formatDateVi(latestFrame.day)} · ${latestFrame.visitTime}`;
      const studentName = input.studentName.trim() || user.fullName;
      const studentCode = input.studentCode.trim() || user.studentCode || '';
      const className = input.className.trim() || user.className || '';
      if (user.role === 'student' && (input.studentName.trim() || input.studentCode.trim() || className)) {
        await repo.updateUserProfile(user.id, {
          fullName: studentName,
          studentCode: studentCode || null,
          className: className || null,
        }).catch(() => {});
      }
      const nowIso = new Date().toISOString();

      const medsText =
        eff.effective.meds.map((m) => m.slice(0, 4).join(' · ')).join('; ') ||
        'Không có thuốc trong đơn tại mốc này';
      const vitalText = VIT_NAMES.map(
        (name, idx) => `${name} ${formatVitalValue(latestFrame.vital, idx)} ${VIT_UNITS[idx]}`
      ).join(' · ');
      const labParts = eff.effective.computedLabs
        .map((x, idx) => (x == null ? '' : `${TESTS[idx]} ${x} ${UNITS[idx]}`))
        .filter(Boolean);
      if (patient.focusMetric && latestFrame.focusValue != null) {
        labParts.push(`${patient.focusMetric} ${latestFrame.focusValue} ${patient.focusUnit}`);
      }

      const practiceActions = eff.effective.notes.map((n) => ({
        time: n.t,
        action: n.a || 'Thao tác y lệnh',
        detail: n.b || '—',
      }));

      const cdssEvents = userCdssLogs
        .filter((log) => log.patientCode === patient.code)
        .slice(0, 50)
        .map((log) => ({
          time: new Date(log.createdAt).toLocaleString('vi-VN'),
          orderSummary: log.orderSummary,
          drug: log.ruleSnapshot.drug,
          mode: log.ruleSnapshot.mode,
          action: log.action,
          reason: log.reason,
        }));

      const snapshot: ExerciseSnapshot = {
        student: studentName,
        code: studentCode,
        answer: input.answer,
        refs: input.refs,
        saved: new Date(nowIso).toLocaleString('vi-VN'),
        when,
        no: exercise.caseIndex + 1,
        patient: patient.name,
        pid: patient.code,
        sex: eff.effective.sex,
        age: eff.effective.age,
        ward: patient.ward,
        week: eff.effective.pregnancyWeek,
        title: exercise.title,
        question: exercise.prompt,
        dx: eff.effective.dx.split('|').join(' • '),
        story: patient.story,
        status: latestFrame.evalText,
        allergy: eff.effective.allergies || 'Chưa ghi nhận',
        history: patient.history,
        prior: patient.priorMeds,
        meds: medsText,
        vital: vitalText,
        labs: labParts.join(' · '),
        submittedAt: nowIso,
        lastEditedAt: practiceState?.updatedAt ?? null,
        practiceActions,
        cdssEvents,
      };

      const submission = await repo.upsertSubmission({
        userId: user.id,
        exerciseId: exercise.id,
        patientCode: exercise.patientCode,
        studentName,
        studentCode,
        answer: input.answer,
        refs: input.refs,
        status: 'submitted',
        snapshot,
        submittedAt: nowIso,
      });

      return {
        submission,
        selfAssessmentHint: exercise.selfAssessmentHint,
      };
    },
  };
}
