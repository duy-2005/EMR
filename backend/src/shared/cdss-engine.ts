import {
  buildOrderSummary,
  buildPatientSnapshotText,
  computeLabResults,
  describeRule,
  hasDrug,
  inRange,
  norm,
  parts,
  TESTS,
} from './clinical-math';
import {
  CdssCondition,
  CdssEvaluationResult,
  CdssHit,
  CdssRule,
  DrugStockItem,
  MedTuple,
} from './types';

export interface PatientEvalContext {
  age: number;
  weight: number;
  height: number;
  sex: string;
  dx: string;
  allergies: string;
  pregnancyWeek: number | null;
  admitDate: string;
  dischargeDate: string | null;
  labs: Array<number | null>;
}

/**
 * Mirrors EMR-HUP.html match(r, med) exactly:
 * - Conditions across different groups combine with AND
 * - ICD-10 conditions (type 1) combine with OR
 * - Lab conditions (type 2) combine with OR
 */
export function matchRule(
  rule: CdssRule,
  medNames: string[],
  patient: PatientEvalContext,
  originalDrugs: string[]
): boolean {
  if (!rule.isEnabled) return false;
  if (!hasDrug(medNames, rule.drug, originalDrugs)) return false;

  const computedLabs = computeLabResults(patient);

  return rule.conditions.every(([t, x, a, b]: CdssCondition) => {
    if (t === 0) {
      return hasDrug(medNames, x, originalDrugs);
    }
    if (t === 1) {
      return rule.conditions.some(([k, y]) => {
        if (k !== 1) return false;
        const targetCode = norm(y);
        return patient.dx.split('|').some((segment) => {
          const dxCode = norm(segment.trim().split(/[ •*]/)[0]);
          return dxCode === targetCode || dxCode.startsWith(`${targetCode}.`);
        });
      });
    }
    if (t === 2) {
      return rule.conditions.some(([k, y, lo, hi]) => {
        if (k !== 2) return false;
        const testIdx = TESTS.indexOf(y as (typeof TESTS)[number]);
        if (testIdx < 0) return false;
        return inRange(computedLabs[testIdx], lo, hi);
      });
    }
    if (t === 3) {
      return inRange(patient.age, a, b);
    }
    if (t === 4) {
      return inRange(patient.pregnancyWeek, a, b);
    }
    if (t === 5) {
      return patient.allergies
        .split(',')
        .map((z) => z.trim())
        .filter(Boolean)
        .some((z) => norm(z) === norm(x));
    }
    return false;
  });
}

export function evaluateOrder(params: {
  rules: CdssRule[];
  patient: PatientEvalContext;
  currentMeds: MedTuple[];
  candidateMed?: MedTuple | null;
  editIndex?: number | null;
  originalDrugs: string[];
  stockMap?: Map<number, DrugStockItem>;
}): CdssEvaluationResult {
  const {
    rules,
    patient,
    currentMeds,
    candidateMed = null,
    editIndex = null,
    originalDrugs,
    stockMap,
  } = params;

  const candidateDrug = candidateMed ? candidateMed[0] : '';
  const medList = currentMeds
    .filter((_, i) => !candidateDrug || editIndex == null || i !== editIndex)
    .map((m) => m[0]);
  if (candidateDrug) {
    medList.push(candidateDrug);
  }

  const matchedRules: CdssRule[] = rules.filter((r) => {
    if (!matchRule(r, medList, patient, originalDrugs)) return false;
    if (!candidateDrug) return true;
    return (
      hasDrug([candidateDrug], r.drug, originalDrugs) ||
      r.conditions.some(([t, x]) => t === 0 && hasDrug([candidateDrug], x, originalDrugs))
    );
  });

  // Built-in always-on checks: allergy & duplicate active ingredient
  const allergyTokens = patient.allergies
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);

  for (const drugName of new Set(medList)) {
    if (candidateDrug && drugName !== candidateDrug) continue;
    if (allergyTokens.some((allergy) => hasDrug([drugName], allergy, originalDrugs))) {
      matchedRules.push({
        id: `sys-allergy-${norm(drugName)}`,
        drug: drugName,
        mode: 2,
        level: 2,
        note: 'Trùng hoạt chất đã ghi nhận dị ứng.',
        conditions: [[5, drugName, '', '']],
        isEnabled: true,
      });
    }
    const drugParts = parts(drugName, originalDrugs);
    const dupCount = medList.filter((other) => {
      const otherParts = parts(other, originalDrugs);
      return drugParts.some((p) => otherParts.includes(p));
    }).length;
    if (dupCount > 1) {
      matchedRules.push({
        id: `sys-dup-${norm(drugName)}`,
        drug: drugName,
        mode: 1,
        level: 1,
        note: 'Trùng hoạt chất trong đơn. Kiểm tra lại tổng liều.',
        conditions: [[0, drugName, '', '']],
        isEnabled: true,
      });
    }
  }

  matchedRules.sort((a, b) => b.mode - a.mode || b.level - a.level);

  const hits: CdssHit[] = matchedRules.map((rule) => ({
    rule,
    description: describeRule(rule),
    action: rule.mode === 2 ? 'Bị chặn' : rule.mode === 0 ? 'Đã thông báo' : 'Chưa xử lý',
  }));

  const computedLabs = computeLabResults(patient);
  const contextSnapshot = buildPatientSnapshotText({
    admitDate: patient.admitDate,
    dischargeDate: patient.dischargeDate,
    sex: patient.sex,
    age: patient.age,
    weight: patient.weight,
    pregnancyWeek: patient.pregnancyWeek,
    dx: patient.dx,
    allergies: patient.allergies,
    meds: currentMeds,
    computedLabs,
    stockMap,
  });

  return {
    hits,
    blocked: hits.some((h) => h.rule.mode === 2),
    hasWarning: hits.some((h) => h.rule.mode === 1),
    contextSnapshot,
    orderSummary: buildOrderSummary(candidateMed, stockMap),
  };
}
