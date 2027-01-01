import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');

const requireFromBackend = createRequire(path.join(rootDir, 'backend', 'package.json'));
const { createClient } = requireFromBackend('@supabase/supabase-js');
const dotenv = requireFromBackend('dotenv');

// Load backend/.env if present
dotenv.config({ path: path.join(rootDir, 'backend', '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Thiếu biến môi trường SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.');
  console.error('Hãy điền trong backend/.env hoặc export trước khi chạy seed.');
  process.exit(1);
}

const seedPath = path.join(__dirname, 'seed-data.json');
const seedData = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function assertOk(result, label) {
  if (result.error) {
    throw new Error(`${label} failed: ${result.error.message}`);
  }
  return result.data;
}

async function batchUpsert(table, rows, options, batchSize = 500) {
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const res = await supabase.from(table).upsert(chunk, options);
    assertOk(res, `Upsert ${table} [${i}..${i + chunk.length - 1}]`);
  }
}

async function main() {
  console.log('Bắt đầu seed dữ liệu EMR-HUP lên Supabase...');

  // 1. Drug classes
  const classRows = seedData.drugClasses.map((c) => ({
    class_index: c.classIndex,
    group_name: c.groupName,
    summary: c.summary,
  }));
  await batchUpsert('drug_classes', classRows, { onConflict: 'class_index' }, 500);
  console.log(`✓ drug_classes: ${classRows.length}`);

  // 2. Drugs stock
  const validClassIndices = new Set(seedData.drugClasses.map((c) => c.classIndex));
  const stockRows = seedData.drugsStock.map((s) => ({
    stock_index: s.stockIndex,
    service_code: s.serviceCode,
    brand_name: s.brandName,
    strength: s.strength,
    active_ingredient: s.activeIngredient,
    category: s.category,
    packaging: s.packaging,
    warehouse: s.warehouse,
    class_index: s.classIndex != null && validClassIndices.has(s.classIndex) ? s.classIndex : null,
  }));
  await batchUpsert('drugs_stock', stockRows, { onConflict: 'stock_index' }, 500);
  console.log(`✓ drugs_stock: ${stockRows.length}`);

  // 3. App reference metadata
  const refRes = await supabase
    .from('app_reference')
    .upsert({ key: 'emr_reference_v1', value: seedData.reference }, { onConflict: 'key' });
  assertOk(refRes, 'Upsert app_reference');
  console.log('✓ app_reference: 1');

  // 4. Patients
  const patientRows = seedData.patients.map((p) => ({
    case_index: p.caseIndex,
    code: p.code,
    name: p.name,
    sex: p.sex,
    age: p.age,
    weight: p.weight,
    height: p.height,
    dx: p.dx,
    allergies: p.allergies,
    ward: p.ward,
    story: p.story,
    pregnancy_week: p.pregnancyWeek,
    admit_date: p.admitDate,
    discharge_date: p.dischargeDate,
    is_active: p.isActive,
    history: p.history,
    prior_meds: p.priorMeds,
    focus_metric: p.focusMetric,
    focus_unit: p.focusUnit,
    clinical_tip: p.clinicalTip,
    default_meds: p.defaultMeds,
    default_labs: p.defaultLabs,
    default_vital: p.defaultVital,
    has_pacs: p.hasPacs,
    pacs_finding: p.pacsFinding,
  }));
  const upsertedPatients = assertOk(
    await supabase
      .from('patients')
      .upsert(patientRows, { onConflict: 'code' })
      .select('id, code'),
    'Upsert patients'
  );
  const patientIdByCode = new Map(upsertedPatients.map((p) => [p.code, p.id]));
  console.log(`✓ patients: ${patientRows.length}`);

  // 5. Clinical frames
  const frameRows = [];
  for (const p of seedData.patients) {
    const patientId = patientIdByCode.get(p.code);
    for (const f of p.frames) {
      frameRows.push({
        patient_id: patientId,
        frame_index: f.frameIndex,
        day: f.day,
        hours_offset: f.hoursOffset,
        sample_time: f.sampleTime,
        reported_time: f.reportedTime,
        visit_time: f.visitTime,
        vital: f.vital,
        labs: f.labs,
        focus_value: f.focusValue,
        meds: f.meds,
        stopped_meds: f.stoppedMeds,
        eval_text: f.evalText,
        plan: f.plan,
      });
    }
  }
  await batchUpsert('clinical_frames', frameRows, { onConflict: 'patient_id,frame_index' }, 200);
  console.log(`✓ clinical_frames: ${frameRows.length}`);

  // 6. Exercises
  const exerciseRows = seedData.exercises.map((ex) => ({
    patient_id: patientIdByCode.get(ex.patientCode),
    case_index: ex.caseIndex,
    title: ex.title,
    prompt: ex.prompt,
    self_assessment_hint: ex.selfAssessmentHint,
    demo_drug: ex.demoDrug,
    source_note: ex.sourceNote,
  }));
  await batchUpsert('exercises', exerciseRows, { onConflict: 'patient_id' }, 100);
  console.log(`✓ exercises: ${exerciseRows.length}`);

  // 7. CDSS rules
  const ruleRows = seedData.cdssRules.map((r) => ({
    seed_key: r.seedKey,
    drug: r.drug,
    mode: r.mode,
    level: r.level,
    note: r.note,
    conditions: r.conditions,
    is_enabled: r.isEnabled,
  }));
  await batchUpsert('cdss_rules', ruleRows, { onConflict: 'seed_key' }, 100);
  console.log(`✓ cdss_rules: ${ruleRows.length}`);

  console.log('Hoàn tất seed dữ liệu EMR-HUP.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
