import { CdssCondition, CdssRule, ClinicalFrame, DrugStockItem, MedTuple } from './types';

export const TESTS = [
  'Kali',
  'Creatinin',
  'Glucose máu',
  'Natri',
  'Calci ion hóa',
  'HCV RNA',
  'eGFR',
  'CrCl',
] as const;

export const UNITS = [
  'mmol/L',
  'µmol/L',
  'mmol/L',
  'mmol/L',
  'mmol/L',
  'log IU/mL',
  'mL/phút/1,73 m²',
  'mL/phút',
] as const;

export const REFS: Array<[number, number] | null> = [
  [3.5, 5.1],
  [55, 110],
  [3.9, 6.1],
  [135, 145],
  [1.12, 1.32],
  null,
  [60, 999],
  null,
];

export const MODES = ['Thông tin', 'Cảnh báo', 'Chặn'] as const;
export const LEVELS = ['Thấp', 'Trung bình', 'Cao'] as const;
export const RULE_TYPES = [
  'Thuốc phối hợp',
  'ICD-10',
  'Xét nghiệm',
  'Tuổi',
  'Tuần thai',
  'Dị ứng',
] as const;
export const VIT_NAMES = ['Huyết áp', 'Nhịp tim', 'SpO₂', 'Nhiệt độ'] as const;
export const VIT_UNITS = ['mmHg', 'lần/phút', '%', '°C'] as const;

export function norm(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd');
}

export function hasText(haystack: unknown, needle: string): boolean {
  if (!needle) return true;
  return norm(haystack).includes(norm(needle));
}

export function canon(x: string): string {
  return norm(x)
    .trim()
    .replace(/\bhydroch?lorothiazide?\b/g, 'hydrochlorothiazid')
    .replace(
      /\b(sertralin|amlodipin|fenofibrat|levothyroxin|fluconazol|metronidazol|omeprazol|esomeprazol)e\b/g,
      '$1'
    )
    .replace(/valproat natri|acid valproic/g, 'natri valproat')
    .replace(/glyceryl trinitrat[e]?/g, 'nitroglycerin')
    .replace(/\bamoxicilin\b/g, 'amoxicillin')
    .replace(/\bspironolactone\b/g, 'spironolacton')
    .replace(/\bacyclovir\b/g, 'aciclovir')
    .replace(/\bacetaminophen\b/g, 'paracetamol');
}

export function parts(drug: string, originalDrugs: string[]): string[] {
  const s = canon(drug);
  const splitParts = s
    .split(/[+;,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const matchedOriginals = originalDrugs
    .filter((x) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(canon(x))}([^a-z0-9]|$)`).test(s))
    .map(canon);
  return [...new Set([s, ...splitParts, ...matchedOriginals])];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function hasDrug(list: string[], target: string, originalDrugs: string[]): boolean {
  const cTarget = canon(target);
  return list.some((y) => parts(y, originalDrugs).includes(cTarget));
}

export function inRange(
  x: number | string | null | undefined,
  a: number | string | null | undefined,
  b: number | string | null | undefined
): boolean {
  if (x == null || x === '') return false;
  const numX = Number(x);
  if (Number.isNaN(numX)) return false;
  const minOk = a == null || a === '' || numX >= Number(a);
  const maxOk = b == null || b === '' || numX <= Number(b);
  return minOk && maxOk;
}

export function formatDateVi(isoDate?: string | null): string {
  if (!isoDate) return '—';
  return isoDate.split('-').reverse().join('/');
}

export function formatVitalValue(vital: number[], index: number): string {
  if (index === 0) return `${vital[0] ?? '—'}/${vital[1] ?? '—'}`;
  return String(vital[index + 1] ?? '—');
}

export function formatProductLabel(item: DrugStockItem | undefined): string {
  if (!item) return '';
  return `${item.warehouse} · ${item.serviceCode} · ${item.brandName} ${item.strength}`.trim();
}

/**
 * Mirrors EMR-HUP.html results(o) exactly:
 * - eGFR: CKD-EPI 2021 (adults >= 18) or Schwartz 2009 (children < 18), null in pregnancy
 * - CrCl: Cockcroft-Gault (adults >= 18), null in pregnancy
 */
export function computeLabResults(input: {
  age: number;
  weight: number;
  height: number;
  sex: string;
  pregnancyWeek: number | null | undefined;
  labs: Array<number | null>;
}): Array<number | null> {
  const { age: a, weight: w, height: h, sex, pregnancyWeek, labs } = input;
  const isFemale = sex === 'Nữ';
  const scrUmol = labs[1];
  const pregnant = pregnancyWeek != null && Number(pregnancyWeek) > 0;

  let egfr: number | null = null;
  let crcl: number | null = null;

  if (scrUmol != null && scrUmol > 0 && !pregnant) {
    if (a < 18) {
      egfr = Number(((0.413 * h * 88.4) / scrUmol).toFixed(2));
    } else {
      const kappa = isFemale ? 0.7 : 0.9;
      const alpha = isFemale ? -0.241 : -0.302;
      const ratio = scrUmol / 88.4 / kappa;
      egfr = Number(
        (
          142 *
          Math.min(ratio, 1) ** alpha *
          Math.max(ratio, 1) ** -1.2 *
          0.9938 ** a *
          (isFemale ? 1.012 : 1)
        ).toFixed(2)
      );
      crcl = Number((((140 - a) * w * 1.23 * (isFemale ? 0.85 : 1)) / scrUmol).toFixed(1));
    }
  }

  return [...labs.slice(0, 6), egfr, crcl];
}

export function describeCondition(cond: CdssCondition): string {
  const [t, x, a, b] = cond;
  const typeName = RULE_TYPES[t] || 'Điều kiện';
  if (t >= 2 && t <= 4) {
    const lo = a === '' || a == null ? '…' : String(a);
    const hi = b === '' || b == null ? '…' : String(b);
    const unit = t === 2 ? UNITS[TESTS.indexOf(x as (typeof TESTS)[number])] || '' : '';
    return `${typeName} ${x} ${lo} – ${hi}${unit ? ` ${unit}` : ''}`.trim();
  }
  return `${typeName} ${x}`.trim();
}

export function describeRule(rule: Pick<CdssRule, 'drug' | 'conditions'>): string {
  return `${rule.drug} · ${rule.conditions.map(describeCondition).join(' / ')}`;
}

export function buildPatientSnapshotText(params: {
  admitDate: string;
  dischargeDate: string | null;
  sex: string;
  age: number;
  weight: number;
  pregnancyWeek: number | null;
  dx: string;
  allergies: string;
  meds: MedTuple[];
  computedLabs: Array<number | null>;
  stockMap?: Map<number, DrugStockItem>;
}): string {
  const {
    admitDate,
    dischargeDate,
    sex,
    age,
    weight,
    pregnancyWeek,
    dx,
    allergies,
    meds,
    computedLabs,
    stockMap,
  } = params;

  const medText = meds
    .map((m) => {
      const prod = m[5] != null && stockMap ? formatProductLabel(stockMap.get(m[5])) : '';
      return `${m.slice(0, 4).join(' ')}${prod ? ` ${prod}` : ''}`;
    })
    .join(', ');

  const labText = computedLabs
    .map((x, i) => (x == null ? '' : `${TESTS[i]} ${x} ${UNITS[i]}`))
    .filter(Boolean)
    .join(', ');

  return [
    `Vào ${formatDateVi(admitDate)}`,
    `Ra ${formatDateVi(dischargeDate)}`,
    sex,
    `${age} tuổi`,
    `${weight} kg`,
    pregnancyWeek ? `Thai ${pregnancyWeek} tuần` : '',
    dx,
    `Dị ứng ${allergies || '—'}`,
    medText,
    labText,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function buildOrderSummary(med: MedTuple | null | undefined, stockMap?: Map<number, DrugStockItem>): string {
  if (!med) return 'Rà soát đơn';
  const prod = med[5] != null && stockMap ? formatProductLabel(stockMap.get(med[5])) : '';
  return `${med.slice(0, 4).join(' · ')}${prod ? ` ${prod}` : ''}`;
}

export function csvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""');
  return `"${raw}"`;
}

export function toCsv(rows: unknown[][]): string {
  return '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function buildDrugLinks(
  activeIngredient: string,
  ukMap: Record<string, string>,
  sampleLabels: Record<string, string>
): { dailyMed: string; emc: string; sampleLabel: string | null } {
  const first = activeIngredient
    .split(/[+;(,]/)
    [0].trim()
    .replace(/[*"]/g, '')
    .replace(/\s+\d.*$/, '')
    .trim();
  const nFirst = norm(first);
  const en = ukMap[nFirst] || ukMap[norm(first.split(' ')[0])] || first || activeIngredient;
  const usOverrides: Record<string, string> = {
    paracetamol: 'Acetaminophen',
    aciclovir: 'Acyclovir',
    salbutamol: 'Albuterol',
    'sodium valproate': 'Valproic acid',
  };
  const us = usOverrides[norm(en)] || en;
  const rawLabel = sampleLabels[norm(activeIngredient)];
  const sampleLabel = rawLabel
    ? rawLabel.startsWith('https')
      ? rawLabel
      : `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${rawLabel}`
    : null;

  return {
    dailyMed: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${encodeURIComponent(us)}`,
    emc: `https://www.medicines.org.uk/emc/search?q=${encodeURIComponent(en)}`,
    sampleLabel,
  };
}

export function frameVisitLabel(frame: ClinicalFrame): string {
  return `${formatDateVi(frame.day)} · ${frame.visitTime}`;
}
