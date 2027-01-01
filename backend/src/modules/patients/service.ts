import crypto from 'node:crypto';
import { z } from 'zod';
import { getSupabaseAdmin } from '../../config/supabase';
import {
  computeLabResults,
  formatDateVi,
  hasText,
  inRange,
  TESTS,
  toCsv,
  UNITS,
} from '../../shared/clinical-math';
import { buildEffectivePatientState } from '../../shared/effective-state';
import { AppError } from '../../shared/local-repository';
import { EmrRepository } from '../../shared/repository';
import {
  ClinicalFrame,
  CreatePatientCaseInput,
  MedTuple,
  PatientFilterParams,
  PatientRecord,
  UpdatePatientCaseInput,
} from '../../shared/types';

const medTupleSchema = z.tuple([
  z.string().min(1),
  z.string(),
  z.string(),
  z.string(),
]);

const clinicalFrameSchema = z.object({
  frameIndex: z.number().int().min(0).max(20).optional().default(0),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày mốc phải theo định dạng YYYY-MM-DD'),
  hoursOffset: z.number().min(0).optional().default(0),
  sampleTime: z.string().max(10).optional().default('08:00'),
  reportedTime: z.string().max(10).optional().default('08:45'),
  visitTime: z.string().max(10).optional().default('09:00'),
  vital: z.array(z.number().min(0)).length(5),
  labs: z.array(z.number().min(0).nullable()).length(6),
  focusValue: z.number().nullable().optional().default(null),
  meds: z.array(medTupleSchema).optional().default([]),
  stoppedMeds: z.array(z.string()).optional().default([]),
  evalText: z.string().max(3000).optional().default(''),
  plan: z.string().max(3000).optional().default(''),
});

export const pacsUploadSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  base64: z.string().min(10, 'Thiếu dữ liệu ảnh'),
});

const exerciseInputSchema = z.object({
  title: z.string().min(1, 'Vui lòng nhập tiêu đề bài tập').max(240),
  prompt: z.string().min(1, 'Vui lòng nhập câu hỏi bài tập').max(2000),
  selfAssessmentHint: z.string().max(4000).optional().default(''),
  demoDrug: z.string().max(120).optional().nullable(),
  sourceNote: z.string().max(300).optional().nullable(),
});

export const createPatientSchema = z.object({
  code: z.string().max(30).optional(),
  name: z.string().min(2, 'Vui lòng nhập họ tên bệnh nhân').max(120),
  sex: z.enum(['Nam', 'Nữ']),
  age: z.number().int().min(0).max(120),
  weight: z.number().min(0.5).max(350),
  height: z.number().min(30).max(250),
  dx: z.string().min(1, 'Vui lòng nhập chẩn đoán').max(600),
  allergies: z.string().max(300).optional().default(''),
  ward: z.string().min(1, 'Vui lòng nhập khoa điều trị').max(120),
  story: z.string().max(2000).optional().default(''),
  pregnancyWeek: z.number().int().min(1).max(42).nullable().optional(),
  admitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày vào viện phải theo định dạng YYYY-MM-DD'),
  dischargeDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày ra viện phải theo định dạng YYYY-MM-DD')
    .nullable()
    .optional(),
  history: z.string().max(2000).optional().default(''),
  priorMeds: z.string().max(2000).optional().default(''),
  focusMetric: z.string().max(120).optional().default('Creatinin'),
  focusUnit: z.string().max(60).optional().default('µmol/L'),
  clinicalTip: z.string().max(1000).optional().default(''),
  defaultMeds: z.array(medTupleSchema).optional(),
  defaultLabs: z.array(z.number().min(0).nullable()).length(6).optional(),
  defaultVital: z.array(z.number().min(0)).length(5).optional(),
  hasPacs: z.boolean().optional().default(false),
  pacsFinding: z.string().max(500).nullable().optional(),
  pacsImageUrl: z
    .string()
    .max(8_000_000)
    .refine(
      (val) =>
        val === '' ||
        /^https?:\/\//i.test(val) ||
        /^data:image\/(png|jpeg|webp);base64,/i.test(val),
      'Đường dẫn ảnh PACS không hợp lệ'
    )
    .nullable()
    .optional(),
  frames: z.array(clinicalFrameSchema).max(20).optional(),
  exercise: exerciseInputSchema.optional(),
});

export const updatePatientSchema = createPatientSchema.partial();

function splitDx(dx: string): { main: string; other: string } {
  const [main, ...rest] = dx.split('|');
  return { main: (main || '').trim(), other: rest.map((s) => s.trim()).filter(Boolean).join(' · ') };
}

function validateRangePair(lo: string | undefined, hi: string | undefined, label: string) {
  const numRe = /^-?\d+(\.\d+)?$/;
  const cleanLo = (lo ?? '').trim().replace(',', '.');
  const cleanHi = (hi ?? '').trim().replace(',', '.');
  if ((cleanLo && !numRe.test(cleanLo)) || (cleanHi && !numRe.test(cleanHi))) {
    throw new AppError(400, `Khoảng ${label} không hợp lệ.`);
  }
  if (cleanLo && cleanHi && Number(cleanLo) > Number(cleanHi)) {
    throw new AppError(400, `Khoảng ${label}: giá trị từ phải nhỏ hơn hoặc bằng giá trị đến.`);
  }
  return [cleanLo, cleanHi] as const;
}

export function filterPatientsList(patients: PatientRecord[], params: PatientFilterParams) {
  const [ageMin, ageMax] = validateRangePair(params.ageMin, params.ageMax, 'tuổi');
  const [weekMin, weekMax] = validateRangePair(params.weekMin, params.weekMax, 'tuần thai');
  const hasLabFilter =
    params.labIndex != null && !Number.isNaN(params.labIndex) && params.labIndex >= 0 && params.labIndex < TESTS.length;
  const [labMin, labMax] = hasLabFilter
    ? validateRangePair(params.labMin, params.labMax, 'xét nghiệm')
    : (['', ''] as const);

  const scope = params.scope || 'all';
  const state = params.state || 'all';

  return patients
    .map((patient) => {
      const { main, other } = splitDx(patient.dx);
      const computedLabs = computeLabResults({
        age: patient.age,
        weight: patient.weight,
        height: patient.height,
        sex: patient.sex,
        pregnancyWeek: patient.pregnancyWeek,
        labs: patient.defaultLabs,
      });
      const labValue = hasLabFilter ? computedLabs[params.labIndex!] : null;

      if (state === 'active' && patient.dischargeDate) return null;
      if (state === 'discharged' && !patient.dischargeDate) return null;
      if (params.q && !hasText(`${patient.name} ${patient.code} ${patient.ward}`, params.q)) return null;

      const dxTarget = scope === 'main' ? main : scope === 'comorbid' ? other : patient.dx;
      if (params.dxq && !hasText(dxTarget, params.dxq)) return null;

      if (params.mq && !hasText(patient.defaultMeds.map((m) => m[0]).join(' '), params.mq)) return null;
      if (params.admitDate && patient.admitDate !== params.admitDate) return null;
      if (params.dischargeDate && patient.dischargeDate !== params.dischargeDate) return null;
      if ((ageMin || ageMax) && !inRange(patient.age, ageMin, ageMax)) return null;
      if ((weekMin || weekMax) && !inRange(patient.pregnancyWeek, weekMin, weekMax)) return null;
      if (hasLabFilter && !inRange(labValue, labMin, labMax)) return null;

      return {
        id: patient.id,
        caseIndex: patient.caseIndex,
        code: patient.code,
        name: patient.name,
        sex: patient.sex,
        age: patient.age,
        weight: patient.weight,
        height: patient.height,
        pregnancyWeek: patient.pregnancyWeek,
        ward: patient.ward,
        admitDate: patient.admitDate,
        dischargeDate: patient.dischargeDate,
        isActive: patient.isActive,
        dx: patient.dx,
        mainDx: main,
        otherDx: other,
        allergies: patient.allergies,
        defaultMeds: patient.defaultMeds,
        computedLabs,
        selectedLabValue: labValue,
        selectedLabUnit: hasLabFilter ? UNITS[params.labIndex!] : null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export function createPatientsService(repo: EmrRepository) {
  return {
    async list(params: PatientFilterParams) {
      const patients = await repo.getPatients();
      const items = filterPatientsList(patients, params);
      return {
        total: patients.length,
        activeCount: patients.filter((p) => !p.dischargeDate).length,
        dischargedCount: patients.filter((p) => Boolean(p.dischargeDate)).length,
        items,
      };
    },

    async getByCode(code: string, userId: string) {
      const patient = await repo.getPatientByCode(code);
      if (!patient) throw new AppError(404, `Không tìm thấy bệnh án ${code}.`);
      const practiceState = await repo.getPracticeState(userId, patient.id);
      return buildEffectivePatientState(patient, practiceState);
    },

    async create(input: z.infer<typeof createPatientSchema>) {
      if (input.sex === 'Nam' && input.pregnancyWeek) {
        throw new AppError(400, 'Kiểm tra lại tuần thai với giới tính Nam.');
      }
      return repo.createPatientCase({
        ...input,
        defaultMeds: input.defaultMeds as MedTuple[] | undefined,
        frames: input.frames as ClinicalFrame[] | undefined,
      } as CreatePatientCaseInput);
    },

    async update(code: string, patch: z.infer<typeof updatePatientSchema>) {
      const updated = await repo.updatePatientCase(code, {
        ...patch,
        defaultMeds: patch.defaultMeds as MedTuple[] | undefined,
        frames: patch.frames as ClinicalFrame[] | undefined,
      } as UpdatePatientCaseInput);
      if (!updated) throw new AppError(404, `Không tìm thấy bệnh án ${code}.`);
      return updated;
    },

    async uploadPacsImage(input: z.infer<typeof pacsUploadSchema>) {
      const buffer = Buffer.from(input.base64, 'base64');
      if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
        throw new AppError(400, 'Ảnh PACS phải có dung lượng từ 1 byte đến tối đa 5 MB.');
      }

      if (repo.mode !== 'supabase') {
        return { url: `data:${input.contentType};base64,${input.base64}` };
      }

      const ext =
        input.contentType === 'image/png'
          ? 'png'
          : input.contentType === 'image/webp'
          ? 'webp'
          : 'jpg';
      const bucket = 'pacs-images';
      const admin = getSupabaseAdmin();

      // Auto-create public bucket if missing
      const { data: buckets } = await admin.storage.listBuckets();
      if (!buckets?.some((b) => b.name === bucket)) {
        const created = await admin.storage.createBucket(bucket, { public: true });
        if (created.error && !created.error.message.toLowerCase().includes('already')) {
          throw new AppError(500, `Không thể tạo kho ảnh PACS: ${created.error.message}`);
        }
      }

      const objectPath = `pacs/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const uploadRes = await admin.storage.from(bucket).upload(objectPath, buffer, {
        contentType: input.contentType,
        upsert: false,
      });
      if (uploadRes.error) {
        throw new AppError(500, `Tải ảnh PACS lên Supabase thất bại: ${uploadRes.error.message}`);
      }
      const { data } = admin.storage.from(bucket).getPublicUrl(objectPath);
      return { url: data.publicUrl };
    },

    async remove(code: string) {
      const ok = await repo.deletePatientCase(code);
      if (!ok) throw new AppError(404, `Không tìm thấy bệnh án ${code}.`);
      return { ok: true };
    },

    async exportCsv(params: PatientFilterParams) {
      const patients = await repo.getPatients();
      const items = filterPatientsList(patients, params);
      const hasLab =
        params.labIndex != null && params.labIndex >= 0 && params.labIndex < TESTS.length;
      const header = [
        'Mã BA',
        'Họ tên',
        'Giới',
        'Tuổi',
        'Tuần thai',
        'Khoa',
        'Ngày vào',
        'Ngày ra',
        'Bệnh chính',
        'Bệnh mắc kèm',
        'Hoạt chất',
        ...(hasLab
          ? [TESTS[params.labIndex!], 'Đơn vị']
          : TESTS.map((t, i) => `${t} (${UNITS[i]})`)),
      ];
      const rows = items.map((item) => [
        item.code,
        item.name,
        item.sex,
        item.age,
        item.pregnancyWeek ?? '',
        item.ward,
        formatDateVi(item.admitDate),
        formatDateVi(item.dischargeDate),
        item.mainDx,
        item.otherDx,
        item.defaultMeds.map((m) => m[0]).join(', '),
        ...(hasLab
          ? [item.selectedLabValue ?? '', item.selectedLabUnit ?? '']
          : item.computedLabs.map((v) => v ?? '')),
      ]);
      return {
        filename: `HUP_BenhNhan_${hasLab ? params.labIndex! + 1 : 'EMR'}.csv`,
        csv: toCsv([header, ...rows]),
      };
    },
  };
}
