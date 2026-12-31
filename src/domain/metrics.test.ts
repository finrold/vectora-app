import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
    PROTEIN_G_PER_KG,
    ageInYears,
    bmi,
    bmr,
    movingAverage7d,
    suggestedProteinG,
    type Goal,
    type WeightEntry,
} from './metrics';

const RUNS = { numRuns: 100 };
const MS_PER_DAY = 86_400_000;

// Número válido para as fórmulas: finito e maior que zero.
const validPositive = fc.double({ min: 0.001, max: 1000, noNaN: true, noDefaultInfinity: true });

// Números inválidos: zero, negativos, NaN e infinitos.
const invalidNumber = fc.constantFrom(0, -0, -1, -250.5, NaN, Infinity, -Infinity);

const anyNumber = fc.oneof(
  fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
  invalidNumber,
);

const isValidNumber = (x: number) => Number.isFinite(x) && x > 0;

// Datas reais entre 1900 e 2100, formatadas como YYYY-MM-DD (UTC).
const realIsoDate = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

// Datas em uma janela curta, para forçar sobreposição na média móvel.
const BASE_DAY = Date.UTC(2024, 0, 1);
const windowedIsoDate = fc
  .integer({ min: 0, max: 20 })
  .map((offset) => new Date(BASE_DAY + offset * MS_PER_DAY).toISOString().slice(0, 10));

const weightEntryArb = fc.record({
  date: windowedIsoDate,
  weightKg: fc.oneof(
    fc.double({ min: 20, max: 200, noNaN: true, noDefaultInfinity: true }),
    invalidNumber,
  ),
});

// Referência de dias a partir de data YYYY-MM-DD, independente da implementação.
function dayNumberOf(isoDate: string): number {
  return Date.UTC(
    Number(isoDate.slice(0, 4)),
    Number(isoDate.slice(5, 7)) - 1,
    Number(isoDate.slice(8, 10)),
  ) / MS_PER_DAY;
}

function isoOfDayNumber(dayNumber: number): string {
  return new Date(dayNumber * MS_PER_DAY).toISOString().slice(0, 10);
}

// Referência de idade: compara mês e dia do aniversário com a data de referência.
function referenceAge(birth: string, reference: string): number {
  const by = Number(birth.slice(0, 4));
  const bm = Number(birth.slice(5, 7));
  const bd = Number(birth.slice(8, 10));
  const ry = Number(reference.slice(0, 4));
  const rm = Number(reference.slice(5, 7));
  const rd = Number(reference.slice(8, 10));
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) {
    age -= 1;
  }
  return age;
}

describe('bmi', () => {
  // Feature: 01-auth-profile, Property 1: IMC segue a fórmula e rejeita entradas inválidas
  it('segue weight / (height/100)² para entradas válidas e retorna null para as demais', () => {
    fc.assert(
      fc.property(anyNumber, anyNumber, (weightKg, heightCm) => {
        const result = bmi(weightKg, heightCm);
        if (isValidNumber(weightKg) && isValidNumber(heightCm)) {
          expect(result).toBe(weightKg / (heightCm / 100) ** 2);
        } else {
          expect(result).toBeNull();
        }
      }),
      RUNS,
    );
  });
});

describe('ageInYears', () => {
  // Feature: 01-auth-profile, Property 2: Idade em anos completos
  it('retorna anos completos para datas válidas com nascimento até a referência', () => {
    fc.assert(
      fc.property(realIsoDate, realIsoDate, (a, b) => {
        const [birth, reference] = a <= b ? [a, b] : [b, a];
        expect(ageInYears(birth, reference)).toBe(referenceAge(birth, reference));
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 2: Idade em anos completos
  it('retorna null para data inválida ou nascimento posterior à referência', () => {
    const invalidDate = fc.constantFrom('2021-02-30', '2021-13-01', '2021-1-01', '2021/01/01', 'abc', '');
    fc.assert(
      fc.property(realIsoDate, invalidDate, (valid, invalid) => {
        expect(ageInYears(invalid, valid)).toBeNull();
        expect(ageInYears(valid, invalid)).toBeNull();
      }),
      RUNS,
    );
    fc.assert(
      fc.property(realIsoDate, realIsoDate, (a, b) => {
        fc.pre(a > b);
        expect(ageInYears(a, b)).toBeNull();
      }),
      RUNS,
    );
  });
});

describe('bmr', () => {
  const sexArb = fc.constantFrom('M' as const, 'F' as const);

  // Feature: 01-auth-profile, Property 3: TMB de Mifflin-St Jeor
  it('aplica Mifflin-St Jeor com +5 para M e -161 para F', () => {
    fc.assert(
      fc.property(
        validPositive,
        fc.double({ min: 100, max: 250, noNaN: true, noDefaultInfinity: true }),
        sexArb,
        realIsoDate,
        realIsoDate,
        (weightKg, heightCm, sex, a, b) => {
          const [birthDate, referenceDate] = a <= b ? [a, b] : [b, a];
          const age = referenceAge(birthDate, referenceDate);
          const offset = sex === 'M' ? 5 : -161;
          const expected = 10 * weightKg + 6.25 * heightCm - 5 * age + offset;
          const result = bmr({ weightKg, heightCm, sex, birthDate, referenceDate });
          expect(result).not.toBeNull();
          expect(result as number).toBeCloseTo(expected, 9);
        },
      ),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 3: TMB de Mifflin-St Jeor
  it('TMB masculina é 166 kcal maior que a feminina com as mesmas entradas', () => {
    fc.assert(
      fc.property(
        validPositive,
        fc.double({ min: 100, max: 250, noNaN: true, noDefaultInfinity: true }),
        realIsoDate,
        realIsoDate,
        (weightKg, heightCm, a, b) => {
          const [birthDate, referenceDate] = a <= b ? [a, b] : [b, a];
          const male = bmr({ weightKg, heightCm, sex: 'M', birthDate, referenceDate }) as number;
          const female = bmr({ weightKg, heightCm, sex: 'F', birthDate, referenceDate }) as number;
          expect(male - female).toBeCloseTo(166, 9);
        },
      ),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 3: TMB de Mifflin-St Jeor
  it('retorna null para peso ou altura inválidos, sexo ausente, nascimento ausente, inválido ou futuro', () => {
    fc.assert(
      fc.property(realIsoDate, (referenceDate) => {
        const base = { weightKg: 70, heightCm: 175, sex: 'M' as const, birthDate: '1990-05-10', referenceDate };
        expect(bmr({ ...base, weightKg: 0 })).toBeNull();
        expect(bmr({ ...base, heightCm: NaN })).toBeNull();
        expect(bmr({ ...base, sex: undefined })).toBeNull();
        expect(bmr({ ...base, sex: null })).toBeNull();
        expect(bmr({ ...base, birthDate: null })).toBeNull();
        expect(bmr({ ...base, birthDate: undefined })).toBeNull();
        expect(bmr({ ...base, birthDate: '2021-02-30' })).toBeNull();
        expect(bmr({ ...base, birthDate: '9999-01-01', referenceDate: '2000-01-01' })).toBeNull();
      }),
      RUNS,
    );
  });
});

describe('suggestedProteinG', () => {
  const goalArb = fc.constantFrom<Goal>('recomposicao', 'cutting', 'bulking');

  // Feature: 01-auth-profile, Property 4: Meta sugerida de proteína
  it('retorna Math.round(peso × fator do Goal) para peso válido e null para o resto', () => {
    fc.assert(
      fc.property(anyNumber, goalArb, (weightKg, goal) => {
        const result = suggestedProteinG(weightKg, goal);
        if (isValidNumber(weightKg)) {
          expect(result).toBe(Math.round(weightKg * PROTEIN_G_PER_KG[goal]));
        } else {
          expect(result).toBeNull();
        }
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 4: Meta sugerida de proteína
  it('usa os fatores 2,0 / 2,2 / 1,8 g por kg', () => {
    expect(PROTEIN_G_PER_KG).toEqual({ recomposicao: 2.0, cutting: 2.2, bulking: 1.8 });
  });
});

describe('movingAverage7d', () => {
  // Modelo de referência: para cada dia d, percorre d-6..d e busca a média diária de cada data.
  function referenceMovingAverage(entries: readonly WeightEntry[]) {
    const valid = entries.filter((e) => isValidNumber(e.weightKg));
    const byDate = new Map<string, number[]>();
    for (const entry of valid) {
      byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry.weightKg]);
    }
    const dailyMean = new Map<string, number>();
    for (const [date, weights] of byDate) {
      dailyMean.set(date, weights.reduce((acc, w) => acc + w, 0) / weights.length);
    }
    return [...dailyMean.keys()]
      .sort()
      .map((date) => {
        const dayNumber = dayNumberOf(date);
        const members: number[] = [];
        for (let offset = 0; offset <= 6; offset += 1) {
          const key = isoOfDayNumber(dayNumber - offset);
          const value = dailyMean.get(key);
          if (value !== undefined) {
            members.push(value);
          }
        }
        return { date, value: members.reduce((acc, v) => acc + v, 0) / members.length };
      });
  }

  // Feature: 01-auth-profile, Property 5: Média móvel equivale ao modelo de referência
  it('cada ponto iguala a média das médias diárias na janela de 7 dias do modelo de referência', () => {
    fc.assert(
      fc.property(fc.array(weightEntryArb, { maxLength: 30 }), (entries) => {
        const actual = movingAverage7d(entries);
        const expected = referenceMovingAverage(entries);
        expect(actual.map((p) => p.date)).toEqual(expected.map((p) => p.date));
        actual.forEach((point, index) => {
          expect(point.value).toBeCloseTo(expected[index].value, 9);
        });
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 5: Média móvel equivale ao modelo de referência
  it('duas medições na mesma data contam como uma média diária', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 20, max: 200, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 20, max: 200, noNaN: true, noDefaultInfinity: true }),
        windowedIsoDate,
        (w1, w2, date) => {
          const result = movingAverage7d([
            { date, weightKg: w1 },
            { date, weightKg: w2 },
          ]);
          expect(result).toHaveLength(1);
          expect(result[0].value).toBeCloseTo((w1 + w2) / 2, 9);
        },
      ),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 6: Estrutura da média móvel
  it('retorna um ponto por data válida distinta, em ordem crescente de data', () => {
    fc.assert(
      fc.property(fc.array(weightEntryArb, { maxLength: 30 }), (entries) => {
        const result = movingAverage7d(entries);
        const validDates = [
          ...new Set(entries.filter((e) => isValidNumber(e.weightKg)).map((e) => e.date)),
        ].sort();
        expect(result.map((p) => p.date)).toEqual(validDates);
      }),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 6: Estrutura da média móvel
  it('não depende da ordem de entrada e não altera a lista recebida', () => {
    fc.assert(
      fc.property(
        fc.array(weightEntryArb, { maxLength: 30 }).chain((entries) =>
          fc.tuple(
            fc.constant(entries),
            fc.shuffledSubarray(entries, { minLength: entries.length, maxLength: entries.length }),
          ),
        ),
        ([entries, shuffled]) => {
          // Cópia rasa: JSON.stringify trocaria -0, NaN e Infinity, e o snapshot deixaria de ser fiel.
          const snapshot = entries.map((entry) => ({ ...entry }));
          const original = movingAverage7d(entries);
          const reordered = movingAverage7d(shuffled);

          expect(entries).toEqual(snapshot);
          expect(reordered.map((p) => p.date)).toEqual(original.map((p) => p.date));
          original.forEach((point, index) => {
            expect(reordered[index].value).toBeCloseTo(point.value, 9);
          });
        },
      ),
      RUNS,
    );
  });

  // Feature: 01-auth-profile, Property 6: Estrutura da média móvel
  it('retorna lista vazia para entrada vazia', () => {
    expect(movingAverage7d([])).toEqual([]);
  });
});
