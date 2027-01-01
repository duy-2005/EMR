import { buildDrugLinks, norm, TESTS, UNITS } from '../../shared/clinical-math';
import { EmrRepository } from '../../shared/repository';
import { DrugClassItem, DrugStockItem, StockQueryParams } from '../../shared/types';

export function createPharmacyService(repo: EmrRepository) {
  function decorateItem(
    item: DrugStockItem,
    classByIndex: Map<number, DrugClassItem>,
    ukMap: Record<string, string>,
    sampleLabels: Record<string, string>
  ): DrugStockItem {
    const classInfo = item.classIndex != null ? classByIndex.get(item.classIndex) ?? null : null;
    return {
      ...item,
      classInfo,
      links: item.activeIngredient
        ? buildDrugLinks(item.activeIngredient, ukMap, sampleLabels)
        : undefined,
    };
  }

  return {
    async getMeta() {
      const [ref, stock, classes] = await Promise.all([
        repo.getReference(),
        repo.getDrugsStock(),
        repo.getDrugClasses(),
      ]);
      const categories = Array.from(new Set(stock.map((s) => s.category).filter(Boolean))).sort();
      const families = Array.from(new Set(classes.map((c) => c.groupName).filter(Boolean))).sort();
      const inpatientCount = stock.filter((s) => s.warehouse === 'Nội trú').length;
      const retailCount = stock.filter((s) => s.warehouse === 'Nhà thuốc').length;
      const missingActiveCount = stock.filter((s) => !s.activeIngredient).length;
      const distinctCodesCount = new Set(stock.map((s) => s.serviceCode)).size;

      return {
        activeIngredients: ref.activeIngredients,
        categories,
        families,
        warehouses: ['Nội trú', 'Nhà thuốc'],
        tests: TESTS,
        units: UNITS,
        stats: {
          total: stock.length,
          inpatientCount,
          retailCount,
          missingActiveCount,
          distinctCodesCount,
        },
      };
    },

    async searchStock(params: StockQueryParams, includeLookup = false) {
      const [stock, classes, ref] = await Promise.all([
        repo.getDrugsStock(),
        repo.getDrugClasses(),
        repo.getReference(),
      ]);
      const classByIndex = new Map(classes.map((c) => [c.classIndex, c]));
      const tokens = norm(params.q || '')
        .split(/\s+/)
        .filter(Boolean);

      const page = Math.max(0, Number(params.page || 0));
      const limit = Math.min(100, Math.max(1, Number(params.limit || 20)));

      const filtered = stock.filter((item) => {
        if (params.warehouse && params.warehouse !== 'Cả hai kho' && item.warehouse !== params.warehouse) {
          return false;
        }
        if (params.category && !params.category.startsWith('Mọi') && !params.category.startsWith('Tất cả')) {
          if (item.category !== params.category) return false;
        }
        if (params.flag === 'missing_active' && item.activeIngredient) return false;
        if (params.flag === 'duplicate_code' && !item.duplicateInWarehouse) return false;

        const classInfo = item.classIndex != null ? classByIndex.get(item.classIndex) : undefined;
        if (params.family && !params.family.startsWith('Tất cả')) {
          if (classInfo?.groupName !== params.family) return false;
        }

        if (tokens.length > 0) {
          const haystack = norm(
            [
              item.serviceCode,
              item.brandName,
              item.strength,
              item.activeIngredient,
              item.category,
              item.packaging,
              item.warehouse,
              includeLookup && classInfo ? `${classInfo.groupName} ${classInfo.summary}` : '',
            ].join(' ')
          );
          if (!tokens.every((t) => haystack.includes(t))) return false;
        }
        return true;
      });

      const slice = filtered
        .slice(page * limit, page * limit + limit)
        .map((item) => decorateItem(item, classByIndex, ref.ukMap, ref.sampleLabels));

      return {
        total: filtered.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
        items: slice,
      };
    },
  };
}
