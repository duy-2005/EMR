import { describe, expect, it } from 'vitest';
import {
  buildDrugLinks,
  canon,
  computeLabResults,
  hasDrug,
} from '../shared/clinical-math';

describe('clinical-math', () => {
  it('normalizes Vietnamese and English drug aliases consistently', () => {
    expect(canon('Amoxicilin')).toBe('amoxicillin');
    expect(canon('Acetaminophen')).toBe('paracetamol');
    expect(canon('Spironolactone')).toBe('spironolacton');
    expect(canon('Valproat natri')).toBe('natri valproat');
    expect(hasDrug(['Amoxicilin + Acid Clavulanic'], 'Amoxicillin', ['Amoxicillin'])).toBe(true);
  });

  it('computes CKD-EPI 2021 eGFR and Cockcroft-Gault CrCl for adults', () => {
    // Case 1: Nguyễn Văn Minh, Nam, 68 tuổi, 65 kg, 168 cm, Scr = 162
    const r = computeLabResults({
      age: 68,
      weight: 65,
      height: 168,
      sex: 'Nam',
      pregnancyWeek: null,
      labs: [5.6, 162, 5.4, 139, 1.2, null],
    });
    expect(r[6]).toBe(39.63);
    expect(r[7]).toBe(35.5);
  });

  it('computes Schwartz 2009 eGFR for pediatric patients and hides CrCl', () => {
    // Case 4: Phạm Gia An, Nam, 10 tuổi, 32 kg, 138 cm, Scr = 48
    const r = computeLabResults({
      age: 10,
      weight: 32,
      height: 138,
      sex: 'Nam',
      pregnancyWeek: null,
      labs: [4.3, 48, 4.6, 140, 1.2, null],
    });
    expect(r[6]).toBeCloseTo((0.413 * 138 * 88.4) / 48, 1);
    expect(r[7]).toBeNull();
  });

  it('omits eGFR and CrCl during pregnancy', () => {
    const r = computeLabResults({
      age: 29,
      weight: 56,
      height: 160,
      sex: 'Nữ',
      pregnancyWeek: 12,
      labs: [4.2, 52, 5.1, 138, 1.2, null],
    });
    expect(r[6]).toBeNull();
    expect(r[7]).toBeNull();
  });

  it('builds DailyMed and eMC links properly', () => {
    const links = buildDrugLinks(
      'Paracetamol',
      { amoxicilin: 'Amoxicillin' },
      { ciprofloxacin: 'https://www.medicines.org.uk/emc/product/7258/smpc' }
    );
    expect(links.dailyMed).toContain('Acetaminophen');
    expect(links.emc).toContain('Paracetamol');
    expect(links.sampleLabel).toBeNull();
  });
});
