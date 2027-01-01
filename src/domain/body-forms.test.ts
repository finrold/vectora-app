import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
    brDateToIso,
    emptyMeasurementForm,
    isoToBrDate,
    isValidIsoDate,
    parseDecimal,
    validateMeasurementForm,
    validateProfileForm,
    type MeasurementFormInput,
    type ProfileFormInput,
} from './body-forms';
import type { Goal, Sex } from './metrics';

const RUNS = { numRuns: 100 };

// Datas reais entre 1900 e 2100, formatadas como YYYY-MM-DD (UTC).
const realIsoDate = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

// Mesma data, formatada como dd-mm-aaaa (o que o usuário digita nos formulários).
const realBrDate = realIsoDate.map((iso) => {
  const [year, month, day] = iso.split('-');
  return `${day}-${month}-${year}`;
});

// Texto que nunca é número para parseDecimal.
const invalidDecimalToken = fc.constantFrom('abc', '1.2.3', '12a', '-', '.', ',', '--5');

const blankText = fc.constantFrom('', ' ', '   ', '\t');

// Texto decimal com 2 casas, ponto ou vírgula, com espaços opcionais.
function decimalText(min: number, max: number) {
  return fc
    .tuple(
      fc.double({ min, max, noNaN: true, noDefaultInfinity: true }),
      fc.boolean(),
      fc.constantFrom('', ' '),
    )
    .map(([n, comma, pad]) => {
      const text = n.toFixed(2);
      return `${pad}${comma ? text.replace('.', ',') : text}${pad}`;
    });
}

// Referência de parse para os textos gerados acima: aceita só o formato numérico explícito.
function referenceParse(text: string): number | null {
  if (!/^\s*[+-]?\d+([.,]\d+)?\s*$/.test(text)) {
    return null;
  }
  return Number(text.trim().replace(',', '.'));
}

// Referência de data ISO real: o round-trip de Date deve devolver o mesmo texto.
function referenceIsValidDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const parsed = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

// Referência de dd-mm-aaaa: devolve a data ISO equivalente, ou null se o formato ou a data não existem.
function referenceBrToIso(text: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text.trim());
  if (!match) {
    return null;
  }
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return referenceIsValidDate(iso) ? iso : null;
}

function referenceIsoToBr(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}-${month}-${year}`;
}

const sexArb = fc.constantFrom<Sex | null>('M', 'F', null);
const goalArb = fc.constantFrom<Goal>('recomposicao', 'cutting', 'bulking');

const profileDateText = fc.oneof(
  fc.constant(''),
  realBrDate,
  fc.constantFrom('31-02-2026', '13-01-2026', '2024-02-29', '1/1/2000', 'abc', '2021/01/01'),
);

const profileIntegerText = fc.oneof(
  blankText,
  fc.integer({ min: -5, max: 5000 }).map(String),
  decimalText(-5, 5000),
  fc.constantFrom('0', '-1', '2.5', 'abc'),
);

const profileInputArb: fc.Arbitrary<ProfileFormInput> = fc.record({
  displayName: fc.oneof(blankText, fc.string({ minLength: 1, maxLength: 20 })),
  sex: sexArb,
  birthDate: profileDateText,
  heightCm: fc.oneof(blankText, decimalText(50, 300), invalidDecimalToken),
  goal: goalArb,
  dailyKcalTarget: profileIntegerText,
  dailyProteinTargetG: profileIntegerText,
});

const measurementInputArb: fc.Arbitrary<MeasurementFormInput> = fc.record({
  measuredAt: fc.oneof(fc.constant(''), realBrDate, fc.constantFrom('31-02-2026', '2026-06-01', 'x')),
  weightKg: fc.oneof(blankText, decimalText(0, 450), invalidDecimalToken),
  waistCm: fc.oneof(blankText, decimalText(0, 300), invalidDecimalToken),
  bodyFatPct: fc.oneof(blankText, decimalText(0, 90), invalidDecimalToken),
  leanMassKg: fc.oneof(blankText, decimalText(0, 1200), invalidDecimalToken),
  visceralFat: fc.oneof(blankText, decimalText(0, 1100), invalidDecimalToken),
  bmrKcal: fc.oneof(
    blankText,
    fc.integer({ min: -5, max: 3000 }).map(String),
    fc.constantFrom('12.5', 'abc'),
  ),
  source: fc.constantFrom('balanca' as const, 'bioimpedancia' as const),
  notes: fc.string({ maxLength: 30 }),
});

describe('validateProfileForm', () => {
  // Feature: 01-auth-profile, Property 7: Validação do formulário de perfil
  it('retorna erro no campo certo se, e somente se, a regra do perfil for violada', () => {
    fc.assert(
      fc.property(profileInputArb, realIsoDate, (input, today) => {
        const expectedErrors: string[] = [];
        if (input.displayName.trim() === '') expectedErrors.push('displayName');
        const height = input.heightCm.trim() === '' ? null : referenceParse(input.heightCm);
        if (input.heightCm.trim() !== '' && (height === null || height < 100 || height > 250)) {
          expectedErrors.push('heightCm');
        }
        if (input.birthDate.trim() !== '') {
          const birthIso = referenceBrToIso(input.birthDate);
          if (birthIso === null || birthIso > today) {
            expectedErrors.push('birthDate');
          }
        }
        for (const field of ['dailyKcalTarget', 'dailyProteinTargetG'] as const) {
          const text = input[field];
          if (text.trim() === '') continue;
          const value = referenceParse(text);
          if (value === null || !Number.isInteger(value) || value <= 0) {
            expectedErrors.push(field);
          }
        }

        const result = validateProfileForm(input, today);
        if (expectedErrors.length === 0) {
          expect(result.ok).toBe(true);
        } else {
          expect(result.ok).toBe(false);
          if (!result.ok) {
            expect(Object.keys(result.errors).sort()).toEqual([...expectedErrors].sort());
          }
        }
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 7: Validação do formulário de perfil
  it('nome obrigatório: vazio após trim gera "Campo obrigatório"; válido é gravado com trim', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 20 }), realIsoDate, (name, today) => {
        const input: ProfileFormInput = {
          displayName: name,
          sex: null,
          birthDate: '',
          heightCm: '',
          goal: 'recomposicao',
          dailyKcalTarget: '',
          dailyProteinTargetG: '',
        };
        const result = validateProfileForm(input, today);
        if (name.trim() === '') {
          expect(result).toEqual({ ok: false, errors: { displayName: 'Campo obrigatório' } });
        } else {
          expect(result.ok).toBe(true);
          if (result.ok) {
            expect(result.value.display_name).toBe(name.trim());
          }
        }
      }),
      RUNS,
    );
  });
});

describe('validateMeasurementForm', () => {
  // Feature: 01-auth-profile, Property 8: Validação do formulário de medição
  it('retorna erro no campo certo se, e somente se, a regra da medição for violada', () => {
    fc.assert(
      fc.property(measurementInputArb, realIsoDate, (input, today) => {
        const expectedErrors: string[] = [];
        if (input.measuredAt.trim() === '') {
          expectedErrors.push('measuredAt');
        } else {
          const measuredIso = referenceBrToIso(input.measuredAt);
          if (measuredIso === null || measuredIso > today) {
            expectedErrors.push('measuredAt');
          }
        }

        const weight = referenceParse(input.weightKg);
        if (input.weightKg.trim() === '' || weight === null || weight < 20 || weight > 400) {
          expectedErrors.push('weightKg');
        }

        const ranges: [keyof MeasurementFormInput, number, number][] = [
          ['waistCm', 30, 250],
          ['bodyFatPct', 1, 80],
          ['leanMassKg', 0, 1000],
        ];
        for (const [field, min, max] of ranges) {
          const text = input[field] as string;
          if (text.trim() === '') continue;
          const value = referenceParse(text);
          const failsExclusiveLower = field === 'leanMassKg' ? value !== null && value <= 0 : false;
          if (value === null || value < min || value > max || failsExclusiveLower) {
            expectedErrors.push(field);
          }
        }

        if (input.visceralFat.trim() !== '') {
          const value = referenceParse(input.visceralFat);
          const rounded = value === null ? null : Math.round(value * 10) / 10;
          if (rounded === null || rounded <= 0 || rounded >= 1000) {
            expectedErrors.push('visceralFat');
          }
        }

        if (input.bmrKcal.trim() !== '') {
          const value = referenceParse(input.bmrKcal);
          if (value === null || !Number.isInteger(value) || value <= 0) {
            expectedErrors.push('bmrKcal');
          }
        }

        const result = validateMeasurementForm(input, today);
        if (expectedErrors.length === 0) {
          expect(result.ok).toBe(true);
        } else {
          expect(result.ok).toBe(false);
          if (!result.ok) {
            expect(Object.keys(result.errors).sort()).toEqual([...expectedErrors].sort());
          }
        }
      }),
      RUNS,
    );
  });
});

describe('campos opcionais e decimais', () => {
  // Feature: 01-auth-profile, Property 9: Campos opcionais em branco viram null e decimais aceitam vírgula
  it('campo opcional em branco vira null e preenchido vira o número correspondente', () => {
    const optionalMeasurementText = (min: number, max: number) =>
      fc.oneof({ arbitrary: blankText, weight: 1 }, { arbitrary: decimalText(min, max), weight: 3 });

    const validMeasurementArb = fc.record({
      measuredAt: realBrDate,
      weightKg: decimalText(20, 400),
      waistCm: optionalMeasurementText(30, 250),
      bodyFatPct: optionalMeasurementText(1, 80),
      leanMassKg: optionalMeasurementText(1, 900),
      visceralFat: optionalMeasurementText(0.1, 990),
      bmrKcal: fc.oneof(blankText, fc.integer({ min: 1, max: 3000 }).map(String)),
      source: fc.constantFrom('balanca' as const, 'bioimpedancia' as const),
      notes: fc.string({ maxLength: 30 }),
    });

    fc.assert(
      fc.property(validMeasurementArb, (input) => {
        // A data de referência é posterior a qualquer data gerada.
        const result = validateMeasurementForm(input, '2100-12-31');
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const payload = result.value;

        // measured_at vai para o banco em AAAA-MM-DD.
        expect(payload.measured_at).toBe(referenceBrToIso(input.measuredAt));

        const optionalNumeric: [string, keyof typeof payload, string][] = [
          ['waistCm', 'waist_cm', input.waistCm],
          ['bodyFatPct', 'body_fat_pct', input.bodyFatPct],
          ['leanMassKg', 'lean_mass_kg', input.leanMassKg],
          ['visceralFat', 'visceral_fat', input.visceralFat],
        ];
        for (const [, key, text] of optionalNumeric) {
          if (text.trim() === '') {
            expect(payload[key]).toBeNull();
          } else {
            const expected = referenceParse(text) as number;
            const target = key === 'visceral_fat' ? Math.round(expected * 10) / 10 : expected;
            expect(payload[key] as number).toBeCloseTo(target, 9);
          }
        }

        if (input.bmrKcal.trim() === '') {
          expect(payload.bmr_kcal).toBeNull();
        } else {
          expect(payload.bmr_kcal).toBe(referenceParse(input.bmrKcal));
        }

        if (input.notes.trim() === '') {
          expect(payload.notes).toBeNull();
        } else {
          expect(payload.notes).toBe(input.notes.trim());
        }
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 9: Campos opcionais em branco viram null e decimais aceitam vírgula
  it('parseDecimal devolve o mesmo número com ponto ou vírgula', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000 }), fc.constantFrom('', ' '), (k, pad) => {
        const n = k / 100;
        const withDot = n.toFixed(2);
        const withComma = withDot.replace('.', ',');
        expect(parseDecimal(`${pad}${withDot}${pad}`)).toBeCloseTo(n, 9);
        expect(parseDecimal(`${pad}${withComma}${pad}`)).toBeCloseTo(n, 9);
      }),
      RUNS,
    );
  });

  it('parseDecimal retorna null para vazio e texto não numérico', () => {
    fc.assert(
      fc.property(fc.oneof(blankText, invalidDecimalToken), (text) => {
        expect(parseDecimal(text)).toBeNull();
      }),
      RUNS,
    );
  });

  it('emptyMeasurementForm começa com a data de hoje em dd-mm-aaaa, fonte balança e campos vazios', () => {
    fc.assert(
      fc.property(realIsoDate, (today) => {
        expect(emptyMeasurementForm(today)).toEqual({
          measuredAt: referenceIsoToBr(today),
          weightKg: '',
          waistCm: '',
          bodyFatPct: '',
          leanMassKg: '',
          visceralFat: '',
          bmrKcal: '',
          source: 'balanca',
          notes: '',
        });
      }),
      RUNS,
    );
  });
});

describe('datas no formato dd-mm-aaaa', () => {
  // Feature: body-black-screen-fix, Property 3: Round trip entre data ISO e data BR
  it('isoToBrDate e brDateToIso são inversos para datas reais', () => {
    fc.assert(
      fc.property(realIsoDate, (iso) => {
        const br = isoToBrDate(iso);
        expect(br).toMatch(/^\d{2}-\d{2}-\d{4}$/);
        expect(brDateToIso(br)).toBe(iso);
      }),
      RUNS,
    );
  });

  // Feature: body-black-screen-fix, Property 3: Round trip entre data ISO e data BR
  it('para todo texto aceito por brDateToIso, isoToBrDate devolve o texto sem espaços nas pontas', () => {
    fc.assert(
      fc.property(fc.oneof(realBrDate, fc.string()), (text) => {
        const iso = brDateToIso(text);
        if (iso !== null) {
          expect(isoToBrDate(iso)).toBe(text.trim());
        }
      }),
      RUNS,
    );
  });

  // Feature: body-black-screen-fix, Property 4: Validação de datas no formato dd-mm-aaaa
  it('brDateToIso aceita se, e somente se, o texto é dd-mm-aaaa e a data existe', () => {
    const dayMonthYear = fc
      .tuple(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 9999 }))
      .map(
        ([d, m, y]) =>
          `${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}-${String(y).padStart(4, '0')}`,
      );
    fc.assert(
      fc.property(fc.oneof(realBrDate, dayMonthYear, fc.string(), realIsoDate), (text) => {
        expect(brDateToIso(text) !== null).toBe(referenceBrToIso(text) !== null);
        expect(brDateToIso(text)).toBe(referenceBrToIso(text));
      }),
      RUNS,
    );
  });

  it('casos de referência: 31-12-2025 e 31-05-1990 são aceitos, 31-02-2026 e 2026-02-01 não', () => {
    expect(brDateToIso('31-12-2025')).toBe('2025-12-31');
    expect(brDateToIso('31-05-1990')).toBe('1990-05-31');
    expect(brDateToIso('31-02-2026')).toBeNull();
    expect(brDateToIso('2026-02-01')).toBeNull();
    expect(brDateToIso('1/1/2000')).toBeNull();
  });
});

describe('isValidIsoDate', () => {
  // Feature: 01-auth-profile, Property 10: Validação de data real no calendário
  it('concorda com a referência de round-trip de Date para strings arbitrárias', () => {
    const dateShaped = fc
      .tuple(
        fc.integer({ min: 0, max: 9999 }),
        fc.integer({ min: 0, max: 13 }),
        fc.integer({ min: 0, max: 32 }),
      )
      .map(([y, m, d]) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

    fc.assert(
      fc.property(fc.oneof(fc.string(), dateShaped), (text) => {
        expect(isValidIsoDate(text)).toBe(referenceIsValidDate(text));
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 10: Validação de data real no calendário
  it('aceita toda data real formatada como YYYY-MM-DD', () => {
    fc.assert(
      fc.property(realIsoDate, (date) => {
        expect(isValidIsoDate(date)).toBe(true);
      }),
      RUNS,
    );
  });

  it('casos de referência do calendário', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-02-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-1-01')).toBe(false);
  });
});
