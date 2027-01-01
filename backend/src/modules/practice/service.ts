import { z } from 'zod';
import { formatDateVi, TESTS, UNITS } from '../../shared/clinical-math';
import { buildEffectivePatientState } from '../../shared/effective-state';
import { AppError } from '../../shared/local-repository';
import { EmrRepository } from '../../shared/repository';
import { PracticeState, UserProfile } from '../../shared/types';

export const startPracticeSchema = z.object({
  frameIndex: z.number().int().min(0).max(20),
});

export const updatePracticeProfileSchema = z.object({
  age: z.number().int().min(1).max(120),
  sex: z.enum(['Nam', 'Nữ']),
  weight: z.number().min(1).max(350),
  height: z.number().min(30).max(250),
  pregnancyWeek: z.number().int().min(1).max(42).nullable().optional(),
  allergies: z.string().max(300),
  dx: z.string().min(1, 'Vui lòng nhập chẩn đoán').max(500),
});

export const updatePracticeLabsSchema = z.object({
  labs: z.array(z.number().min(0).nullable()).length(6),
});

export const addNoteSchema = z.object({
  a: z.string().max(1000).default(''),
  b: z.string().max(1000).default(''),
});

export function createPracticeService(repo: EmrRepository) {
  async function requirePatient(code: string) {
    const patient = await repo.getPatientByCode(code);
    if (!patient) throw new AppError(404, `Không tìm thấy bệnh án ${code}.`);
    return patient;
  }

  async function ensureMutableState(user: UserProfile, patientCode: string): Promise<PracticeState> {
    const patient = await requirePatient(patientCode);
    const existing = await repo.getPracticeState(user.id, patient.id);
    if (existing) {
      if (existing.practiceFrameIndex == null && patient.dischargeDate) {
        throw new AppError(400, 'Hồ sơ đã ra viện. Vui lòng tạo bản thực hành theo mốc trước khi chỉnh sửa.');
      }
      return existing;
    }
    if (patient.dischargeDate) {
      throw new AppError(400, 'Hồ sơ đã ra viện. Vui lòng tạo bản thực hành theo mốc trước khi chỉnh sửa.');
    }
    return {
      userId: user.id,
      patientId: patient.id,
      patientCode: patient.code,
      practiceFrameIndex: null,
      profileOverride: null,
      meds: structuredClone(patient.defaultMeds),
      labs: patient.defaultLabs.slice(),
      vital: patient.defaultVital.slice(),
      notes: [],
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    async startAtFrame(user: UserProfile, patientCode: string, frameIndex: number) {
      const patient = await requirePatient(patientCode);
      const frame = patient.frames[frameIndex];
      if (!frame) throw new AppError(400, 'Mốc thời gian không hợp lệ.');

      const state: PracticeState = {
        userId: user.id,
        patientId: patient.id,
        patientCode: patient.code,
        practiceFrameIndex: frameIndex,
        profileOverride: patient.caseIndex === 22 && frame.focusValue != null
          ? { weight: frame.focusValue }
          : null,
        meds: structuredClone(frame.meds),
        labs: frame.labs.slice(),
        vital: frame.vital.slice(),
        notes: [
          {
            a: 'Mở bản thực hành',
            b: `Chọn mốc ${frameIndex + 1} (${formatDateVi(frame.day)} · ${frame.visitTime})`,
            t: `${new Date().toLocaleString('vi-VN')} · ${user.fullName}`,
          },
        ],
        updatedAt: new Date().toISOString(),
      };
      const saved = await repo.upsertPracticeState(state);
      return buildEffectivePatientState(patient, saved);
    },

    async reset(user: UserProfile, patientCode: string, resetAll: boolean) {
      const patient = await requirePatient(patientCode);
      await repo.deletePracticeState(user.id, patient.id);
      if (resetAll) {
        const ex = await repo.getExerciseByPatientCode(patient.code);
        if (ex) {
          const existing = await repo.getSubmission(user.id, ex.id);
          // Do not allow students to wipe a submission that has already been graded
          if (existing && existing.status !== 'graded') {
            await repo.deleteSubmission(user.id, ex.id);
          }
        }
      }
      return buildEffectivePatientState(patient, null);
    },

    async updateProfile(
      user: UserProfile,
      patientCode: string,
      patch: z.infer<typeof updatePracticeProfileSchema>
    ) {
      if (patch.sex === 'Nam' && patch.pregnancyWeek) {
        throw new AppError(400, 'Kiểm tra lại tuần thai với giới tính Nam.');
      }
      const patient = await requirePatient(patientCode);
      const state = await ensureMutableState(user, patientCode);
      state.profileOverride = {
        ...(state.profileOverride || {}),
        age: patch.age,
        sex: patch.sex,
        weight: patch.weight,
        height: patch.height,
        pregnancyWeek: patch.pregnancyWeek ?? null,
        allergies: patch.allergies.trim(),
        dx: patch.dx.trim(),
      };
      state.notes.unshift({
        a: 'Chỉnh sửa hồ sơ',
        b: [
          `${patch.sex}, ${patch.age} tuổi, ${patch.weight} kg, ${patch.height} cm`,
          patch.pregnancyWeek ? `Thai ${patch.pregnancyWeek} tuần` : 'Không mang thai',
          `Dị ứng: ${patch.allergies.trim() || 'Không'}`,
          `Chẩn đoán: ${patch.dx.trim()}`,
        ].join(' · '),
        t: `${new Date().toLocaleString('vi-VN')} · ${user.fullName}`,
      });
      const saved = await repo.upsertPracticeState(state);
      return buildEffectivePatientState(patient, saved);
    },

    async updateLabs(user: UserProfile, patientCode: string, labs: Array<number | null>) {
      if (labs[1] != null && labs[1] < 0.01) {
        throw new AppError(400, 'Creatinin phải lớn hơn 0.');
      }
      const patient = await requirePatient(patientCode);
      const state = await ensureMutableState(user, patientCode);
      state.labs = labs.slice(0, 6);
      const labSummary = state.labs
        .map((v, i) => (v == null ? '' : `${TESTS[i]} ${v} ${UNITS[i]}`))
        .filter(Boolean)
        .join(' · ');
      state.notes.unshift({
        a: 'Chỉnh sửa xét nghiệm LIS',
        b: labSummary || 'Xóa các chỉ số LIS',
        t: `${new Date().toLocaleString('vi-VN')} · ${user.fullName}`,
      });
      const saved = await repo.upsertPracticeState(state);
      return buildEffectivePatientState(patient, saved);
    },

    async addNote(user: UserProfile, patientCode: string, a: string, b: string) {
      if (!a.trim() && !b.trim()) {
        throw new AppError(400, 'Vui lòng nhập nội dung diễn biến hoặc y lệnh.');
      }
      const patient = await requirePatient(patientCode);
      const state = await ensureMutableState(user, patientCode);
      state.notes.unshift({
        a: a.trim(),
        b: b.trim(),
        t: `${new Date().toLocaleString('vi-VN')} · ${user.fullName}`,
      });
      const saved = await repo.upsertPracticeState(state);
      return buildEffectivePatientState(patient, saved);
    },

    async stopMed(user: UserProfile, patientCode: string, medIndex: number) {
      const patient = await requirePatient(patientCode);
      const state = await ensureMutableState(user, patientCode);
      if (medIndex < 0 || medIndex >= state.meds.length) {
        throw new AppError(404, 'Không tìm thấy thuốc cần ngừng.');
      }
      const [removed] = state.meds.splice(medIndex, 1);
      state.notes.unshift({
        a: '',
        b: `Ngừng ${removed[0]}`,
        t: `${new Date().toLocaleString('vi-VN')} · ${user.fullName}`,
      });
      const saved = await repo.upsertPracticeState(state);
      return buildEffectivePatientState(patient, saved);
    },
  };
}
