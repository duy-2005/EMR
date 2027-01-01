import { computeLabResults } from './clinical-math';
import { EffectivePatientState, PatientRecord, PracticeState } from './types';

export function buildEffectivePatientState(
  patient: PatientRecord,
  practiceState: PracticeState | null
): EffectivePatientState {
  const override = practiceState?.profileOverride || null;
  const isPractice = Boolean(practiceState && practiceState.practiceFrameIndex != null);
  const frameLimit = isPractice ? (practiceState!.practiceFrameIndex as number) : patient.frames.length - 1;

  const sex = override?.sex ?? patient.sex;
  const age = override?.age ?? patient.age;
  const weight = override?.weight ?? patient.weight;
  const height = override?.height ?? patient.height;
  const dx = override?.dx ?? patient.dx;
  const allergies = override?.allergies ?? patient.allergies;
  const pregnancyWeek =
    override && 'pregnancyWeek' in override ? (override.pregnancyWeek ?? null) : patient.pregnancyWeek;

  const meds = practiceState ? practiceState.meds : patient.defaultMeds;
  const labs = practiceState ? practiceState.labs : patient.defaultLabs;
  const vital = practiceState ? practiceState.vital : patient.defaultVital;
  const notes = practiceState ? practiceState.notes : [];
  const dischargeDate = isPractice ? null : patient.dischargeDate;

  const visibleFrames = patient.frames
    .slice(0, frameLimit + 1)
    .map((f, idx) => (idx === frameLimit ? { ...f, labs, meds } : f));

  const computedLabs = computeLabResults({
    age,
    weight,
    height,
    sex,
    pregnancyWeek,
    labs,
  });

  return {
    patient,
    practiceState,
    effective: {
      name: patient.name,
      sex,
      age,
      weight,
      height,
      dx,
      allergies,
      pregnancyWeek,
      ward: patient.ward,
      admitDate: patient.admitDate,
      dischargeDate,
      story: patient.story,
      meds,
      labs,
      vital,
      notes,
      isPractice,
      practiceFrameIndex: practiceState?.practiceFrameIndex ?? null,
      computedLabs,
    },
    visibleFrames,
  };
}
