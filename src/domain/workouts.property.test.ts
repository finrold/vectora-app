import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { brDateToIso, isoToBrDate } from './body-forms';
import {
  nextSetNumber,
  rirToRpe,
  rpeToRir,
  suggestDoubleProgression,
  summarizeSession,
  validateSetInput,
  validateTemplateItem,
  type SetRecord,
  type TemplateItemInput,
} from './workouts';

const RUNS = { numRuns: 100 };

// Cargas em múltiplos de 0,25 kg: representáveis sem erro de ponto flutuante.
const quarterKgLoad = fc.integer({ min: 0, max: 2000 }).map((k) => k / 4);
// Passo de carga de 0,25 a 20 kg, em múltiplos de 0,25.
const loadStep = fc.integer({ min: 1, max: 80 }).map((k) => k / 4);

// Valor inteiro dentro ou perto da faixa, com a mesma chance de ser decimal para testar a rejeição.
const nearRange = (min: number, max: number) =>
  fc.oneof(
    fc.integer({ min: min - 3, max: max + 3 }),
    fc.double({ min: min - 3, max: max + 3, noNaN: true }),
  );

// --- Property 1: dupla progressão segue a regra da carga de referência ---
// Validates: Requirements 4.3, 4.4
describe('Property 1: dupla progressão segue a regra da carga de referência', () => {
  it('sobe a carga só quando todas as Séries de referência batem repMax e há targetSets delas', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ weightKg: quarterKgLoad, reps: fc.integer({ min: 1, max: 50 }) }), {
          minLength: 1,
          maxLength: 8,
        }),
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 50 }),
        loadStep,
        (rawSets, targetSets, boundA, boundB, step) => {
          const sets: SetRecord[] = rawSets.map((s, i) => ({ setNumber: i + 1, ...s }));
          const repMin = Math.min(boundA, boundB);
          const repMax = Math.max(boundA, boundB);

          const ref = Math.max(...sets.map((s) => s.weightKg));
          const referenceSets = sets.filter((s) => s.weightKg === ref);
          const shouldIncrease =
            referenceSets.length >= targetSets && referenceSets.every((s) => s.reps >= repMax);

          const result = suggestDoubleProgression(sets, { targetSets, repMin, repMax, loadStepKg: step });

          if (shouldIncrease) {
            expect(result).toEqual({ kind: 'increase', loadKg: ref + step, repsMin: repMin, repsMax: repMax });
          } else {
            expect(result).toEqual({ kind: 'maintain', loadKg: ref, repsMin: repMin, repsMax: repMax });
          }
        },
      ),
      RUNS,
    );
  });
});

// --- Property 2: próximo número de série é o maior mais um ---
// Validates: Requirements 3.3
describe('Property 2: próximo número de série é o maior mais um', () => {
  it('nextSetNumber devolve max(existentes, 0) + 1', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 1000 }), { maxLength: 30 }), (numbers) => {
        expect(nextSetNumber(numbers)).toBe(Math.max(0, ...numbers) + 1);
      }),
      RUNS,
    );
  });
});

// --- Property 3: vírgula e ponto decimal dão o mesmo valor de carga ---
// Validates: Requirements 3.4
describe('Property 3: vírgula e ponto decimal dão o mesmo valor de carga', () => {
  it('o texto com vírgula e o texto com ponto resultam no mesmo weightKg', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50000 }), (cents) => {
        const dotText = (cents / 100).toFixed(2);
        const commaText = dotText.replace('.', ',');
        const expected = Number(dotText);

        const withDot = validateSetInput({ weightText: dotText, repsText: '10', rirText: '' });
        const withComma = validateSetInput({ weightText: commaText, repsText: '10', rirText: '' });

        expect(withDot.ok).toBe(true);
        expect(withComma.ok).toBe(true);
        if (withDot.ok && withComma.ok) {
          expect(withComma.value.weightKg).toBe(withDot.value.weightKg);
          expect(withDot.value.weightKg).toBe(expected);
        }
      }),
      RUNS,
    );
  });
});

// --- Property 4: validação da Série aceita exatamente os valores válidos ---
// Validates: Requirements 3.5, 3.6
describe('Property 4: validação da Série aceita exatamente os valores válidos', () => {
  // Texto numérico com valor conhecido, ou texto inválido com valor null.
  const weightCase = fc.oneof(
    fc.tuple(fc.integer({ min: -5000, max: 60000 }), fc.boolean()).map(([cents, useComma]) => {
      const dot = (cents / 100).toFixed(2);
      return { text: useComma ? dot.replace('.', ',') : dot, value: cents / 100 as number | null };
    }),
    fc.constantFrom(
      { text: '', value: null },
      { text: ' ', value: null },
      { text: 'abc', value: null },
      { text: '1e2', value: null },
      { text: '--5', value: null },
      { text: '1.2.3', value: null },
      { text: '5,', value: 5 },
      { text: ',5', value: 0.5 },
    ),
  );

  const repsCase = fc.oneof(
    fc.integer({ min: -5, max: 120 }).map((n) => ({ text: String(n), value: n as number | null })),
    fc.constantFrom(
      { text: '', value: null },
      { text: '8,5', value: null },
      { text: 'x', value: null },
    ),
  );

  const rirCase = fc.oneof(
    fc.constant({ text: '', value: null as number | null }),
    fc.integer({ min: -2, max: 8 }).map((n) => ({ text: String(n), value: n as number | null })),
    fc.constantFrom({ text: 'x', value: null }, { text: '2,5', value: null }),
  );

  it('ok só quando carga, repetições e RIR (se informado) estão nas faixas', () => {
    fc.assert(
      fc.property(weightCase, repsCase, rirCase, (weight, reps, rir) => {
        const weightOk = weight.value !== null && weight.value >= 0 && weight.value <= 500;
        const repsOk =
          reps.value !== null && Number.isInteger(reps.value) && reps.value >= 1 && reps.value <= 100;
        const rirOk =
          rir.text.trim() === '' ||
          (rir.value !== null && Number.isInteger(rir.value) && rir.value >= 0 && rir.value <= 5);
        const expectedOk = weightOk && repsOk && rirOk;

        const result = validateSetInput({ weightText: weight.text, repsText: reps.text, rirText: rir.text });

        expect(result.ok).toBe(expectedOk);
        if (result.ok) {
          expect(result.value.weightKg).toBe(weight.value);
          expect(result.value.reps).toBe(reps.value);
          expect(result.value.rpe).toBe(rir.text.trim() === '' ? null : rirToRpe(rir.value as number));
        }
      }),
      RUNS,
    );
  });
});

// --- Property 5: RIR e RPE são inversos dentro da faixa ---
// Validates: Requirements 3.6
describe('Property 5: RIR e RPE são inversos dentro da faixa', () => {
  it('rirToRpe fica entre 5 e 10 e rpeToRir desfaz a conversão', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5 }), (rir) => {
        const rpe = rirToRpe(rir);
        expect(rpe).toBeGreaterThanOrEqual(5);
        expect(rpe).toBeLessThanOrEqual(10);
        expect(rpeToRir(rpe)).toBe(rir);
      }),
      RUNS,
    );
  });
});

// --- Property 6: validação do Item aceita exatamente as faixas definidas ---
// Validates: Requirements 2.3
describe('Property 6: validação do Item aceita exatamente as faixas definidas', () => {
  it('ok só quando cada campo está na faixa e repMin <= repMax', () => {
    const itemArb = fc.record({
      targetSets: nearRange(1, 10),
      repMin: nearRange(1, 30),
      repMax: nearRange(1, 50),
      loadStepKg: fc.oneof(
        fc.double({ min: 0, max: 25, noNaN: true }),
        fc.constantFrom(0.25, 0.2499, 20, 20.01),
      ),
      restSeconds: nearRange(0, 600),
    });

    fc.assert(
      fc.property(itemArb, (item: TemplateItemInput) => {
        const isInt = (x: number, min: number, max: number) => Number.isInteger(x) && x >= min && x <= max;
        const expectedOk =
          isInt(item.targetSets, 1, 10) &&
          isInt(item.repMin, 1, 30) &&
          isInt(item.repMax, 1, 50) &&
          item.repMin <= item.repMax &&
          item.loadStepKg >= 0.25 &&
          item.loadStepKg <= 20 &&
          isInt(item.restSeconds, 0, 600);

        expect(validateTemplateItem(item).ok).toBe(expectedOk);
      }),
      RUNS,
    );
  });
});

// --- Property 7: resumo de sessão soma volume e conta séries ---
// Validates: Requirements 5.1, 5.2, 5.3
describe('Property 7: resumo de sessão soma volume e conta séries', () => {
  it('setCount é o tamanho da lista e volumeKg é a soma em centavos dividida por 100', () => {
    const setArb = fc.record({
      weightCents: fc.integer({ min: 0, max: 50000 }),
      reps: fc.integer({ min: 1, max: 100 }),
    });

    fc.assert(
      fc.property(fc.array(setArb, { maxLength: 20 }), (rawSets) => {
        const sets: SetRecord[] = rawSets.map((s, i) => ({
          setNumber: i + 1,
          weightKg: s.weightCents / 100,
          reps: s.reps,
        }));
        const totalCents = rawSets.reduce((sum, s) => sum + s.weightCents * s.reps, 0);

        const result = summarizeSession(sets);

        expect(result.setCount).toBe(sets.length);
        expect(result.volumeKg).toBe(totalCents / 100);
      }),
      RUNS,
    );
  });

  it('lista vazia resulta em zeros', () => {
    expect(summarizeSession([])).toEqual({ volumeKg: 0, setCount: 0 });
  });
});

// --- Property 8: datas ISO ida e volta em dd-mm-aaaa ---
// Validates: Requirements 6.2, 7.1
describe('Property 8: datas ISO ida e volta em dd-mm-aaaa', () => {
  it('isoToBrDate tem formato dd-mm-aaaa e brDateToIso desfaz a conversão', () => {
    const realIsoDate = fc
      .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
      .map((d) => d.toISOString().slice(0, 10));

    fc.assert(
      fc.property(realIsoDate, (iso) => {
        const br = isoToBrDate(iso);
        expect(br).toMatch(/^\d{2}-\d{2}-\d{4}$/);
        expect(brDateToIso(br)).toBe(iso);
      }),
      RUNS,
    );
  });
});
