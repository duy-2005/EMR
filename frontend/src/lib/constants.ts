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
export const VIT_COLORS = ['#077958', '#be425f', '#2167bb', '#bc650c'] as const;
export const NO_LAB_FOCUS = ['Cân nặng', 'Điểm đau NRS', 'Lưu lượng đỉnh', 'Glucose mao mạch'];
export const ROUTES = [
  'Uống',
  'Tiêm tĩnh mạch',
  'Truyền tĩnh mạch',
  'Tiêm dưới da',
  'Tiêm bắp',
  'Dùng ngoài',
  'Hít',
];

export const ROLE_LABELS: Record<string, string> = {
  student: 'Sinh viên',
  pharmacist: 'Dược sĩ CDSS',
  lecturer: 'Giảng viên',
  admin: 'Quản trị viên',
};

export const formatDate = (iso?: string | null) =>
  iso ? iso.split('-').reverse().join('/') : '—';

export const frameLabel = (day: string, time: string) =>
  `${formatDate(day).slice(0, 5)} ${time}`;

export const vitalValue = (vital: number[], idx: number) =>
  idx === 0 ? `${vital[0] ?? '—'}/${vital[1] ?? '—'}` : String(vital[idx + 1] ?? '—');

export function computeFrameLabs(params: {
  age: number;
  weight: number;
  height: number;
  sex: string;
  pregnancyWeek: number | null;
  labs: Array<number | null>;
}): Array<number | null> {
  const { age: a, weight: w, height: h, sex, pregnancyWeek, labs } = params;
  const f = sex === 'Nữ';
  const s = labs[1];
  const pregnant = pregnancyWeek != null && pregnancyWeek > 0;
  let egfr: number | null = null;
  let crcl: number | null = null;
  if (s != null && s > 0 && !pregnant) {
    if (a < 18) {
      egfr = Number(((0.413 * h * 88.4) / s).toFixed(2));
    } else {
      const k = f ? 0.7 : 0.9;
      const al = f ? -0.241 : -0.302;
      const ratio = s / 88.4 / k;
      egfr = Number(
        (142 * Math.min(ratio, 1) ** al * Math.max(ratio, 1) ** -1.2 * 0.9938 ** a * (f ? 1.012 : 1)).toFixed(2)
      );
      crcl = Number((((140 - a) * w * 1.23 * (f ? 0.85 : 1)) / s).toFixed(1));
    }
  }
  return [...labs.slice(0, 6), egfr, crcl];
}
