import { describe, expect, it } from 'vitest';
import { evaluateOrder } from '../shared/cdss-engine';
import { LocalRepository } from '../shared/local-repository';

describe('cdss-engine', () => {
  it('detects warning, block, and allergy alerts accurately on Case 1 (BA-26001)', async () => {
    const repo = new LocalRepository();
    const patient = (await repo.getPatientByCode('BA-26001'))!;
    const rules = await repo.getCdssRules();
    const ref = await repo.getReference();

    const ctx = {
      age: patient.age,
      weight: patient.weight,
      height: patient.height,
      sex: patient.sex,
      dx: patient.dx,
      allergies: patient.allergies,
      pregnancyWeek: patient.pregnancyWeek,
      admitDate: patient.admitDate,
      dischargeDate: patient.dischargeDate,
      labs: patient.defaultLabs,
    };

    // Ibuprofen + Warfarin -> warning (mode 1)
    const ibu = evaluateOrder({
      rules,
      patient: ctx,
      currentMeds: patient.defaultMeds,
      candidateMed: ['Ibuprofen', '400 mg', 'Uống', 'Khi đau'],
      originalDrugs: ref.originalDrugs,
    });
    expect(ibu.hasWarning).toBe(true);
    expect(ibu.blocked).toBe(false);

    // Clarithromycin + Simvastatin -> blocked (mode 2)
    const cla = evaluateOrder({
      rules,
      patient: ctx,
      currentMeds: patient.defaultMeds,
      candidateMed: ['Clarithromycin', '500 mg', 'Uống', '2 lần/ngày'],
      originalDrugs: ref.originalDrugs,
    });
    expect(cla.blocked).toBe(true);

    // Amoxicillin -> built-in allergy block (mode 2)
    const amox = evaluateOrder({
      rules,
      patient: ctx,
      currentMeds: patient.defaultMeds,
      candidateMed: ['Amoxicillin', '500 mg', 'Uống', '3 lần/ngày'],
      originalDrugs: ref.originalDrugs,
    });
    expect(amox.blocked).toBe(true);
    expect(amox.hits.some((h) => h.rule.note.includes('dị ứng'))).toBe(true);
  });

  it('matches multi-condition AND/OR rule on Case 3 (BA-26003) and stops matching when pregnancy week changes', async () => {
    const repo = new LocalRepository();
    const patient = (await repo.getPatientByCode('BA-26003'))!;
    const rules = await repo.getCdssRules();
    const ref = await repo.getReference();

    const baseCtx = {
      age: patient.age,
      weight: patient.weight,
      height: patient.height,
      sex: patient.sex,
      dx: patient.dx,
      allergies: patient.allergies,
      pregnancyWeek: 35,
      admitDate: patient.admitDate,
      dischargeDate: patient.dischargeDate,
      labs: patient.defaultLabs,
    };

    const hitRes = evaluateOrder({
      rules,
      patient: baseCtx,
      currentMeds: patient.defaultMeds,
      candidateMed: ['Aciclovir', '400 mg', 'Uống', '3 lần/ngày'],
      originalDrugs: ref.originalDrugs,
    });
    expect(hitRes.hits.some((h) => h.rule.drug === 'Aciclovir')).toBe(true);

    const missRes = evaluateOrder({
      rules,
      patient: { ...baseCtx, pregnancyWeek: 28 },
      currentMeds: patient.defaultMeds,
      candidateMed: ['Aciclovir', '400 mg', 'Uống', '3 lần/ngày'],
      originalDrugs: ref.originalDrugs,
    });
    expect(missRes.hits.some((h) => h.rule.drug === 'Aciclovir')).toBe(false);
  });

  it('blocks Metformin when eGFR < 30 and Spironolacton when Potassium >= 5.2 on Case 2 (BA-26002)', async () => {
    const repo = new LocalRepository();
    const patient = (await repo.getPatientByCode('BA-26002'))!;
    const rules = await repo.getCdssRules();
    const ref = await repo.getReference();

    const ctx = {
      age: patient.age,
      weight: patient.weight,
      height: patient.height,
      sex: patient.sex,
      dx: patient.dx,
      allergies: patient.allergies,
      pregnancyWeek: patient.pregnancyWeek,
      admitDate: patient.admitDate,
      dischargeDate: patient.dischargeDate,
      labs: patient.defaultLabs,
    };

    const met = evaluateOrder({
      rules,
      patient: ctx,
      currentMeds: patient.defaultMeds,
      candidateMed: ['Metformin', '500 mg', 'Uống', 'Sau ăn'],
      originalDrugs: ref.originalDrugs,
    });
    expect(met.blocked).toBe(true);

    const spiro = evaluateOrder({
      rules,
      patient: ctx,
      currentMeds: patient.defaultMeds,
      candidateMed: ['Spironolacton', '25 mg', 'Uống', 'Sáng'],
      originalDrugs: ref.originalDrugs,
    });
    expect(spiro.blocked).toBe(true);
  });
});
