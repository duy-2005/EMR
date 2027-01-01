import { z } from 'zod';
import { evaluateOrder } from '../../shared/cdss-engine';
import {
  describeRule,
  formatDateVi,
  formatProductLabel,
  hasText,
  LEVELS,
  MODES,
  norm,
  toCsv,
} from '../../shared/clinical-math';
import { buildEffectivePatientState } from '../../shared/effective-state';
import { AppError } from '../../shared/local-repository';
import { EmrRepository } from '../../shared/repository';
import { CdssCondition, MedTuple, PracticeState, UserProfile } from '../../shared/types';

export const conditionSchema = z.tuple([
  z.number().int().min(0).max(5),
  z.string(),
  z.union([z.string(), z.number()]),
  z.union([z.string(), z.number()]),
]);

export const ruleInputSchema = z.object({
  drug: z.string().min(1, 'Chọn hoạt chất chính'),
  mode: z.number().int().min(0).max(2),
  level: z.number().int().min(0).max(2),
  note: z.string().min(1, 'Vui lòng nhập nội dung cảnh báo'),
  conditions: z.array(conditionSchema),
  isEnabled: z.boolean().default(true),
});

export const rulePatchSchema = ruleInputSchema.partial();

export const candidateMedSchema = z.object({
  drug: z.string().min(1),
  dose: z.string().min(1),
  route: z.string().min(1),
  freq: z.string().min(1),
  stockIndex: z.number().int().min(0).optional().nullable(),
});

export const evaluateSchema = z.object({
  patientCode: z.string().min(1),
  candidateMed: candidateMedSchema.optional().nullable(),
  editIndex: z.number().int().min(0).optional().nullable(),
});

export const commitSchema = evaluateSchema.extend({
  decision: z.enum(['accept', 'override']),
  reason: z.string().max(1000).optional().default(''),
});

function validateConditions(drug: string, conditions: CdssCondition[]) {
  for (const [t, x, a, b] of conditions) {
    if ((t === 0 || t === 5) && !x.trim()) {
      throw new AppError(400, 'Kiểm tra lại hoạt chất trong điều kiện bổ sung.');
    }
    if (t === 0 && norm(x) === norm(drug)) {
      throw new AppError(400, 'Hoạt chất phối hợp không được trùng hoạt chất chính.');
    }
    if (t === 1 && !x.trim()) {
      throw new AppError(400, 'Vui lòng nhập mã ICD-10 cho điều kiện.');
    }
    if (t >= 2 && t <= 4) {
      const loEmpty = a === '' || a == null;
      const hiEmpty = b === '' || b == null;
      if (loEmpty && hiEmpty) {
        throw new AppError(400, 'Cần nhập ít nhất một đầu khoảng cho điều kiện số.');
      }
      if (!loEmpty && !hiEmpty && Number(a) > Number(b)) {
        throw new AppError(400, 'Giá trị từ phải nhỏ hơn hoặc bằng giá trị đến.');
      }
    }
  }
}

export function createCdssService(repo: EmrRepository) {
  async function loadEvalBundle(user: UserProfile, patientCode: string) {
    const [patient, rules, ref, stock] = await Promise.all([
      repo.getPatientByCode(patientCode),
      repo.getCdssRules(),
      repo.getReference(),
      repo.getDrugsStock(),
    ]);
    if (!patient) throw new AppError(404, `Không tìm thấy bệnh án ${patientCode}.`);
    const practiceState = await repo.getPracticeState(user.id, patient.id);
    const effectiveState = buildEffectivePatientState(patient, practiceState);
    const stockMap = new Map(stock.map((s) => [s.stockIndex, s]));
    return { patient, practiceState, effectiveState, rules, ref, stockMap };
  }

  function toMedTuple(
    user: UserProfile,
    candidate: z.infer<typeof candidateMedSchema> | null | undefined,
    activeIngredients: string[]
  ): MedTuple | null {
    if (!candidate) return null;
    const matchedDrug = activeIngredients.find((x) => norm(x) === norm(candidate.drug));
    if (!matchedDrug) {
      throw new AppError(400, 'Chọn hoạt chất hợp lệ trong danh mục.');
    }
    return [
      matchedDrug,
      candidate.dose.trim(),
      candidate.route.trim(),
      candidate.freq.trim(),
      user.fullName,
      candidate.stockIndex ?? undefined,
    ];
  }

  return {
    async listRules(q?: string) {
      const rules = await repo.getCdssRules();
      const filtered = q
        ? rules.filter((r) => hasText(`${describeRule(r)} ${r.note}`, q))
        : rules;
      return {
        items: filtered.map((r) => ({ ...r, description: describeRule(r) })),
        total: filtered.length,
      };
    },

    async createRule(user: UserProfile, input: z.infer<typeof ruleInputSchema>) {
      validateConditions(input.drug, input.conditions);
      const created = await repo.createCdssRule({ ...input, createdBy: user.id });
      return { ...created, description: describeRule(created) };
    },

    async updateRule(user: UserProfile, id: string, patch: z.infer<typeof rulePatchSchema>) {
      const rules = await repo.getCdssRules();
      const existing = rules.find((r) => r.id === id);
      if (!existing) throw new AppError(404, 'Không tìm thấy quy tắc CDSS.');
      const isLecturer = ['lecturer', 'admin'].includes(user.role);
      if (!isLecturer && (existing.seedKey || existing.createdBy !== user.id)) {
        throw new AppError(403, 'Chỉ Giảng viên mới được sửa quy tắc chuẩn hoặc quy tắc của người khác.');
      }
      validateConditions(patch.drug ?? existing.drug, patch.conditions ?? existing.conditions);
      const updated = await repo.updateCdssRule(id, patch);
      if (!updated) throw new AppError(404, 'Không tìm thấy quy tắc CDSS.');
      return { ...updated, description: describeRule(updated) };
    },

    async toggleRule(user: UserProfile, id: string) {
      const rules = await repo.getCdssRules();
      const existing = rules.find((r) => r.id === id);
      if (!existing) throw new AppError(404, 'Không tìm thấy quy tắc CDSS.');
      const isLecturer = ['lecturer', 'admin'].includes(user.role);
      if (!isLecturer && (existing.seedKey || existing.createdBy !== user.id)) {
        throw new AppError(403, 'Chỉ Giảng viên mới được tắt/bật quy tắc chuẩn của hệ thống.');
      }
      const updated = await repo.updateCdssRule(id, { isEnabled: !existing.isEnabled });
      return { ...updated!, description: describeRule(updated!) };
    },

    async deleteRule(user: UserProfile, id: string) {
      const rules = await repo.getCdssRules();
      const existing = rules.find((r) => r.id === id);
      if (!existing) throw new AppError(404, 'Không tìm thấy quy tắc CDSS.');
      const isLecturer = ['lecturer', 'admin'].includes(user.role);
      if (!isLecturer && (existing.seedKey || existing.createdBy !== user.id)) {
        throw new AppError(403, 'Chỉ Giảng viên mới được xóa quy tắc chuẩn hoặc quy tắc của người khác.');
      }
      const ok = await repo.deleteCdssRule(id);
      if (!ok) throw new AppError(404, 'Không tìm thấy quy tắc CDSS.');
      return { ok: true };
    },

    async evaluate(user: UserProfile, input: z.infer<typeof evaluateSchema>) {
      const { effectiveState, rules, ref, stockMap } = await loadEvalBundle(user, input.patientCode);
      const medTuple = toMedTuple(user, input.candidateMed, ref.activeIngredients);
      if (medTuple && effectiveState.effective.dischargeDate) {
        throw new AppError(400, 'Bệnh án đã ra viện. Vui lòng tạo bản thực hành theo mốc trước khi kê đơn.');
      }
      return evaluateOrder({
        rules,
        patient: effectiveState.effective,
        currentMeds: effectiveState.effective.meds,
        candidateMed: medTuple,
        editIndex: input.editIndex ?? null,
        originalDrugs: ref.originalDrugs,
        stockMap,
      });
    },

    async commit(user: UserProfile, input: z.infer<typeof commitSchema>) {
      const { patient, practiceState, effectiveState, rules, ref, stockMap } = await loadEvalBundle(
        user,
        input.patientCode
      );
      const medTuple = toMedTuple(user, input.candidateMed, ref.activeIngredients);
      if (medTuple && effectiveState.effective.dischargeDate) {
        throw new AppError(400, 'Bệnh án đã ra viện. Vui lòng tạo bản thực hành theo mốc trước khi kê đơn.');
      }

      const evaluation = evaluateOrder({
        rules,
        patient: effectiveState.effective,
        currentMeds: effectiveState.effective.meds,
        candidateMed: medTuple,
        editIndex: input.editIndex ?? null,
        originalDrugs: ref.originalDrugs,
        stockMap,
      });

      const isOverride = input.decision === 'override';
      if (isOverride && evaluation.blocked) {
        throw new AppError(400, 'Không thể lưu y lệnh khi có cảnh báo mức Chặn.');
      }
      if (isOverride && evaluation.hasWarning && !input.reason.trim()) {
        throw new AppError(400, 'Cần ghi lý do khi tiếp tục bất chấp cảnh báo.');
      }

      const latestFrame = effectiveState.visibleFrames[effectiveState.visibleFrames.length - 1];
      const contextPrefix = `${effectiveState.effective.isPractice ? 'Bản thực hành' : 'Hồ sơ chính'} · ${formatDateVi(latestFrame?.day)} · ${latestFrame?.visitTime || ''}`;
      const actorLabel = user.studentCode ? `${user.studentCode} ${user.fullName}` : user.fullName;

      // Write CDSS alert audit logs
      const logEntries = evaluation.hits.map((hit) => {
        let action = hit.action;
        let reason = '';
        if (hit.rule.mode === 1) {
          if (evaluation.blocked) action = 'Có cảnh báo chặn';
          else if (isOverride) {
            action = 'Từ chối';
            reason = input.reason.trim();
          } else {
            action = 'Chấp nhận';
          }
        }
        return {
          userId: user.id,
          actorName: actorLabel,
          patientId: patient.id,
          patientCode: patient.code,
          patientName: patient.name,
          ward: patient.ward,
          contextSnapshot: `${contextPrefix} · ${evaluation.contextSnapshot}`,
          orderSummary: evaluation.orderSummary,
          ruleSnapshot: {
            id: hit.rule.id,
            drug: hit.rule.drug,
            mode: hit.rule.mode,
            level: hit.rule.level,
            note: hit.rule.note,
            conditions: hit.rule.conditions,
            description: hit.description,
          },
          action,
          reason,
        };
      });

      await repo.appendCdssLogs(logEntries);

      let savedMed = false;
      let nextPracticeState: PracticeState | null = practiceState;

      if (medTuple && (!evaluation.hits.some((h) => h.rule.mode > 0) || isOverride)) {
        const baseState: PracticeState = practiceState
          ? structuredClone(practiceState)
          : {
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

        if (input.editIndex != null && input.editIndex >= 0 && input.editIndex < baseState.meds.length) {
          baseState.meds[input.editIndex] = medTuple;
        } else {
          baseState.meds.push(medTuple);
        }

        const prod = medTuple[5] != null ? formatProductLabel(stockMap.get(medTuple[5])) : '';
        baseState.notes.unshift({
          a: '',
          b: `Lưu y lệnh ${medTuple.slice(0, 4).join(' · ')}${prod ? ` ${prod}` : ''}`,
          t: `${new Date().toLocaleString('vi-VN')} · ${user.fullName}`,
        });

        nextPracticeState = await repo.upsertPracticeState(baseState);
        savedMed = true;
      }

      const infoMessages = evaluation.hits
        .filter((h) => h.rule.mode === 0)
        .map((h) => h.rule.note);

      return {
        saved: savedMed,
        evaluation,
        infoMessages,
        patientState: buildEffectivePatientState(patient, nextPracticeState),
      };
    },

    async listLogs(user: UserProfile, filter: { q?: string; mode?: string }) {
      // Only lecturer/admin can view all students' CDSS logs; student & guest pharmacist see only their own
      const canSeeAll = ['lecturer', 'admin'].includes(user.role);
      const rawLogs = await repo.getCdssLogs(canSeeAll ? undefined : { userId: user.id });
      const modeFilter = filter.mode !== undefined && filter.mode !== '' ? Number(filter.mode) : null;

      const items = rawLogs.filter((z) => {
        if (modeFilter != null && !Number.isNaN(modeFilter) && z.ruleSnapshot.mode !== modeFilter) {
          return false;
        }
        if (filter.q && !hasText(JSON.stringify(z), filter.q)) return false;
        return true;
      });

      return {
        total: items.length,
        byMode: [0, 1, 2].map((m) => items.filter((z) => z.ruleSnapshot.mode === m).length),
        overrideCount: items.filter((z) => z.action === 'Từ chối').length,
        items,
      };
    },

    async exportLogsCsv(user: UserProfile, filter: { q?: string; mode?: string }) {
      const { items } = await this.listLogs(user, filter);
      const header = [
        'Thời gian',
        'Mã BA',
        'Họ tên',
        'Khoa',
        'Người chỉ định',
        'Hồ sơ khi cảnh báo',
        'Y lệnh',
        'Quy tắc',
        'Xử lý',
        'Nguy hiểm',
        'Nội dung',
        'Phản hồi',
        'Lý do',
      ];
      const rows = items.map((z) => [
        new Date(z.createdAt).toLocaleString('vi-VN'),
        z.patientCode,
        z.patientName,
        z.ward,
        z.actorName,
        z.contextSnapshot,
        z.orderSummary,
        z.ruleSnapshot.description || describeRule(z.ruleSnapshot),
        MODES[z.ruleSnapshot.mode] || '',
        LEVELS[z.ruleSnapshot.level] || '',
        z.ruleSnapshot.note,
        z.action,
        z.reason,
      ]);
      return { filename: 'HUP_CDSS.csv', csv: toCsv([header, ...rows]) };
    },

    async clearLogs() {
      const deletedCount = await repo.clearCdssLogs();
      return { ok: true, deletedCount };
    },
  };
}
