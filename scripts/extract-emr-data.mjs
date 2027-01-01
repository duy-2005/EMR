import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const htmlPath = path.join(rootDir, 'EMR-HUP.html');
const seedOutPath = path.join(rootDir, 'supabase', 'seed', 'seed-data.json');
const logoOutPath = path.join(rootDir, 'frontend', 'public', 'logo-hup.webp');

const html = fs.readFileSync(htmlPath, 'utf8');

// Extract embedded base64 webp logo
const logoMatch = html.match(/src="(data:image\/webp;base64,([^"]+))"/);
if (!logoMatch) {
  throw new Error('Could not find embedded base64 webp logo in EMR-HUP.html');
}
const logoBuffer = Buffer.from(logoMatch[2], 'base64');
fs.mkdirSync(path.dirname(logoOutPath), { recursive: true });
fs.writeFileSync(logoOutPath, logoBuffer);

// Extract <script>...</script> body
const scriptStart = html.indexOf('<script>');
const scriptEnd = html.lastIndexOf('</script>');
if (scriptStart === -1 || scriptEnd === -1 || scriptEnd <= scriptStart) {
  throw new Error('Could not locate <script>...</script> block in EMR-HUP.html');
}
let scriptBody = html.slice(scriptStart + '<script>'.length, scriptEnd);

// Remove side-effect DOM listeners and initial go() call (single lines)
scriptBody = scriptBody
  .replace(/^document\.addEventListener\(.*\)\s*$/gm, '')
  .replace(/^globalThis\.addEventListener\?\.\(.*\)\s*$/gm, '')
  .replace(/^go\(\)\s*$/gm, '');

// Append export hook to capture lexical const/let declarations cleanly
scriptBody += `
;globalThis.__EXPORT__ = {
  stock,
  drugs,
  original,
  cases,
  base,
  teaching,
  sourceNote,
  episodes,
  activeCases,
  noLabs,
  tasks,
  mapDrug,
  classes,
  uk,
  labels,
  tests,
  units,
  refs,
  modes,
  levels,
  types,
  vitNames,
  vitUnits,
  palette
};
`;

const dummyEl = () => ({
  innerHTML: '',
  textContent: '',
  value: '',
  className: '',
  hidden: false,
  open: false,
  scrollTop: 0,
  selectedIndex: 0,
  style: {},
  classList: {
    add() {},
    remove() {},
    contains() { return false; },
  },
  showModal() {},
  close() {},
  focus() {},
  contains() { return false; },
  replaceChildren() {},
  nextElementSibling: null,
});

const sandbox = {
  console,
  Math,
  Date,
  Map,
  Set,
  Array,
  Object,
  String,
  Number,
  Boolean,
  RegExp,
  JSON,
  Error,
  encodeURIComponent,
  decodeURIComponent,
  setTimeout: () => 0,
  clearTimeout: () => {},
  scrollTo: () => {},
  structuredClone: globalThis.structuredClone,
  confirm: () => false,
  alert: () => {},
  localStorage: {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  },
  document: {
    getElementById: dummyEl,
    querySelector: () => ({ src: '' }),
    createElement: dummyEl,
    addEventListener: () => {},
    body: dummyEl(),
    title: '',
  },
  URL: {
    createObjectURL: () => '',
    revokeObjectURL: () => {},
  },
  Blob: class Blob {},
  Option: class Option {},
  __EXPORT__: null,
};
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(scriptBody, sandbox, { filename: 'EMR-HUP.inline.js' });

const data = sandbox.__EXPORT__;
if (!data) {
  throw new Error('Failed to capture exported variables from EMR-HUP.html');
}

const pacsIndices = new Set([0, 3, 7, 17, 22]);
const pacsFindings = {
  0: 'Bóng tim hơi rộng. Chưa thấy đám mờ khu trú hai phế trường.',
  3: 'Đám mờ vùng đáy phổi phải. Đối chiếu với triệu chứng hô hấp.',
  7: 'Đám mờ thùy dưới phổi trái.',
  17: 'Chưa thấy bất thường khu trú trên phim mô phỏng.',
  22: 'Bóng tim to, tăng đậm rốn phổi hai bên.',
};

const pad3 = (n) => String(n).padStart(3, '0');

const patients = data.cases.map((c, i) => {
  const ep = data.episodes[i];
  const isActive = data.activeCases.includes(i + 1);
  return {
    caseIndex: i,
    code: `BA-26${pad3(i + 1)}`,
    name: c.name,
    sex: c.sex,
    age: Number(c.age),
    weight: Number(c.w),
    height: Number(c.h),
    dx: c.dx,
    allergies: c.all || '',
    ward: c.ward,
    story: c.story,
    pregnancyWeek: c.week === '' || c.week == null ? null : Number(c.week),
    admitDate: c.admit,
    dischargeDate: c.out || null,
    isActive,
    history: ep.hx,
    priorMeds: ep.prior,
    focusMetric: ep.focus,
    focusUnit: ep.unit,
    clinicalTip: ep.tip,
    defaultMeds: c.med,
    defaultLabs: c.labs,
    defaultVital: c.vital,
    hasPacs: pacsIndices.has(i),
    pacsFinding: pacsFindings[i] || null,
    frames: ep.points.map((pt, j) => ({
      frameIndex: j,
      day: pt.day,
      hoursOffset: Number(pt.h),
      sampleTime: pt.time,
      reportedTime: pt.reported,
      visitTime: pt.visit,
      vital: pt.vital,
      labs: pt.labs,
      focusValue: pt.value,
      meds: pt.med,
      stoppedMeds: pt.stop,
      evalText: pt.evalText,
      plan: pt.plan,
    })),
  };
});

const exercises = data.tasks.map((t, i) => {
  const [title, prompt, selfAssessmentHint] = t;
  const demoDrug = i >= 5 ? data.teaching[i - 5][10] : null;
  const srcNote = i >= 6 && i <= 14 ? data.sourceNote[i - 5] : null;
  return {
    caseIndex: i,
    patientCode: `BA-26${pad3(i + 1)}`,
    title,
    prompt,
    selfAssessmentHint,
    demoDrug,
    sourceNote: srcNote,
  };
});

const cdssRules = data.base.map((r, i) => ({
  seedKey: `base-rule-${String(i + 1).padStart(2, '0')}`,
  drug: r.d,
  mode: Number(r.m),
  level: Number(r.l),
  note: r.n,
  conditions: r.c,
  isEnabled: Boolean(r.on),
}));

const drugClasses = data.classes.map(([groupName, summary], i) => ({
  classIndex: i,
  groupName,
  summary,
}));

const drugsStock = data.stock.map((row, i) => ({
  stockIndex: i,
  serviceCode: row[0],
  brandName: row[1],
  strength: row[2] || '',
  activeIngredient: row[3] || '',
  category: row[4] || '',
  packaging: row[5] || '',
  warehouse: row[6] || '',
  classIndex: data.mapDrug[i] != null && data.mapDrug[i] >= 0 ? data.mapDrug[i] : null,
}));

const seedPayload = {
  patients,
  exercises,
  cdssRules,
  drugClasses,
  drugsStock,
  reference: {
    activeIngredients: data.drugs,
    originalDrugs: data.original,
    ukMap: data.uk,
    sampleLabels: data.labels,
    noLabs: data.noLabs,
    tests: data.tests,
    units: data.units,
    refs: data.refs,
    modes: data.modes,
    levels: data.levels,
    types: data.types,
    vitNames: data.vitNames,
    vitUnits: data.vitUnits,
    palette: data.palette,
  },
};

fs.mkdirSync(path.dirname(seedOutPath), { recursive: true });
fs.writeFileSync(seedOutPath, JSON.stringify(seedPayload, null, 2), 'utf8');

const totalFrames = patients.reduce((acc, p) => acc + p.frames.length, 0);
console.log('Extraction complete:');
console.log(`- patients: ${patients.length}`);
console.log(`- clinical frames: ${totalFrames}`);
console.log(`- exercises: ${exercises.length}`);
console.log(`- cdssRules: ${cdssRules.length}`);
console.log(`- drugClasses: ${drugClasses.length}`);
console.log(`- drugsStock: ${drugsStock.length}`);
console.log(`- activeIngredients: ${data.drugs.length}`);
console.log(`- originalDrugs: ${data.original.length}`);
console.log(`- logo bytes: ${logoBuffer.length}`);
console.log(`- wrote: ${seedOutPath}`);
console.log(`- wrote: ${logoOutPath}`);
