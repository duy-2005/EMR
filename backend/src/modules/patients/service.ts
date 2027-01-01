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
import { PatientFilterParams, PatientRecord } from '../../shared/types';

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
