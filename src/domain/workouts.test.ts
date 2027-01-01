import { describe, expect, it } from 'vitest';
import {
  localIsoDateFromInstant,
  nextSetNumber,
  rirToRpe,
  rpeToRir,
  suggestDoubleProgression,
  summarizeSession,
  validateSetInput,
  validateTemplateItem,
  type ProgressionInput,
  type SetRecord,
  type TemplateItemInput,
} from './workouts';

const PROGRESSION: ProgressionInput = { targetSets: 3, repMin: 8, repMax: 12, loadStepKg: 2.5 };

const validItem: TemplateItemInput = {
  targetSets: 3,
  repMin: 8,
  repMax: 12,
  loadStepKg: 2,
  restSeconds: 90,
};

const set = (setNumber: number, weightKg: number, reps: number): SetRecord => ({
  setNumber,
  weightKg,
  reps,
});

const setInput = (weightText: string, repsText = '10', rirText = '') => ({
  weightText,
  repsText,
  rirText,
});

describe('suggestDoubleProgression', () => {
  it('retorna no_history sem Séries', () => {
    expect(suggestDoubleProgression([], PROGRESSION)).toEqual({ kind: 'no_history' });
  });

  it('mantém a carga quando há menos Séries de referência que targetSets', () => {
    const sets = [set(1, 40, 12), set(2, 40, 12)];
    expect(suggestDoubleProgression(sets, PROGRESSION)).toEqual({
      kind: 'maintain',
      loadKg: 40,
      repsMin: 8,
      repsMax: 12,
    });
  });

  it('mantém a carga quando uma Série de referência fica abaixo de repMax', () => {
    const sets = [set(1, 40, 12), set(2, 40, 12), set(3, 40, 11)];
    expect(suggestDoubleProgression(sets, PROGRESSION).kind).toBe('maintain');
  });

  it('sobe a carga quando todas as Séries de referência batem o teto', () => {
    const sets = [set(1, 40, 12), set(2, 40, 12), set(3, 40, 13)];
    expect(suggestDoubleProgression(sets, PROGRESSION)).toEqual({
      kind: 'increase',
      loadKg: 42.5,
      repsMin: 8,
      repsMax: 12,
    });
  });

  it('usa a maior carga como referência e ignora Séries mais leves', () => {
    const sets = [set(1, 30, 12), set(2, 30, 12), set(3, 30, 12), set(4, 35, 8)];
    expect(suggestDoubleProgression(sets, PROGRESSION)).toEqual({
      kind: 'maintain',
      loadKg: 35,
      repsMin: 8,
      repsMax: 12,
    });
  });
});

describe('summarizeSession', () => {
  it('retorna zeros para lista vazia', () => {
    expect(summarizeSession([])).toEqual({ volumeKg: 0, setCount: 0 });
  });

  it('calcula volume com carga decimal', () => {
    expect(summarizeSession([set(1, 22.5, 10)])).toEqual({ volumeKg: 225, setCount: 1 });
  });

  it('soma Séries sem erro de ponto flutuante', () => {
    const sets = [set(1, 0.1, 3), set(2, 0.2, 3), set(3, 0.3, 3)];
    expect(summarizeSession(sets)).toEqual({ volumeKg: 1.8, setCount: 3 });
  });
});

describe('nextSetNumber', () => {
  it('devolve 1 para lista vazia', () => {
    expect(nextSetNumber([])).toBe(1);
  });

  it('devolve o maior número mais um, mesmo com lacunas', () => {
    expect(nextSetNumber([1, 2, 5])).toBe(6);
  });
});

describe('validateSetInput', () => {
  it('aceita vírgula e ponto com o mesmo valor', () => {
    const comma = validateSetInput(setInput('22,5'));
    const dot = validateSetInput(setInput('22.5'));
    expect(comma).toEqual(dot);
    expect(comma).toEqual({ ok: true, value: { weightKg: 22.5, reps: 10, rpe: null } });
  });

  it('aceita carga 0 para peso corporal', () => {
    expect(validateSetInput(setInput('0'))).toEqual({
      ok: true,
      value: { weightKg: 0, reps: 10, rpe: null },
    });
  });

  it('recusa carga -1', () => {
    const result = validateSetInput(setInput('-1'));
    expect(result.ok).toBe(false);
  });

  it('recusa carga acima de 500 kg e aceita o limite', () => {
    expect(validateSetInput(setInput('500')).ok).toBe(true);
    expect(validateSetInput(setInput('500,5')).ok).toBe(false);
  });

  it('recusa texto vazio e texto não numérico na carga', () => {
    expect(validateSetInput(setInput('')).ok).toBe(false);
    expect(validateSetInput(setInput('abc')).ok).toBe(false);
  });

  it('aceita repetições 1 e 100 e recusa 0 e 101', () => {
    expect(validateSetInput(setInput('10', '1')).ok).toBe(true);
    expect(validateSetInput(setInput('10', '100')).ok).toBe(true);
    expect(validateSetInput(setInput('10', '0')).ok).toBe(false);
    expect(validateSetInput(setInput('10', '101')).ok).toBe(false);
  });

  it('recusa repetições decimais e negativas', () => {
    expect(validateSetInput(setInput('10', '8,5')).ok).toBe(false);
    expect(validateSetInput(setInput('10', '-3')).ok).toBe(false);
  });

  it('converte RIR em rpe e recusa RIR 6', () => {
    expect(validateSetInput(setInput('10', '10', '2'))).toEqual({
      ok: true,
      value: { weightKg: 10, reps: 10, rpe: 8 },
    });
    expect(validateSetInput(setInput('10', '10', '6')).ok).toBe(false);
  });

  it('retorna erro por campo para cada campo inválido', () => {
    const result = validateSetInput(setInput('-1', '0', '9'));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(['reps', 'rir', 'weightKg']);
    }
  });
});

describe('validateTemplateItem', () => {
  it('aceita os valores de borda inferior e superior', () => {
    expect(
      validateTemplateItem({ targetSets: 1, repMin: 1, repMax: 1, loadStepKg: 0.25, restSeconds: 0 }).ok,
    ).toBe(true);
    expect(
      validateTemplateItem({ targetSets: 10, repMin: 30, repMax: 50, loadStepKg: 20, restSeconds: 600 }).ok,
    ).toBe(true);
  });

  it('recusa valores logo fora de cada faixa', () => {
    const outside: TemplateItemInput[] = [
      { ...validItem, targetSets: 0 },
      { ...validItem, targetSets: 11 },
      { ...validItem, repMin: 0 },
      { ...validItem, repMin: 31, repMax: 50 },
      { ...validItem, repMax: 51 },
      { ...validItem, loadStepKg: 0.2 },
      { ...validItem, loadStepKg: 20.25 },
      { ...validItem, restSeconds: -1 },
      { ...validItem, restSeconds: 601 },
    ];
    for (const item of outside) {
      expect(validateTemplateItem(item).ok).toBe(false);
    }
  });

  it('recusa repMin maior que repMax', () => {
    const result = validateTemplateItem({ ...validItem, repMin: 12, repMax: 8 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.repMax).toBeDefined();
    }
  });
});

describe('rirToRpe e rpeToRir', () => {
  it('convertem nos extremos da faixa', () => {
    expect(rirToRpe(0)).toBe(10);
    expect(rirToRpe(5)).toBe(5);
    expect(rpeToRir(10)).toBe(0);
    expect(rpeToRir(5)).toBe(5);
  });
});

describe('localIsoDateFromInstant', () => {
  it('usa a data local do dispositivo perto da meia-noite', () => {
    // Instantes montados no fuso local, para o teste valer em qualquer TZ.
    const justAfterMidnight = new Date(2026, 0, 15, 0, 30).toISOString();
    const justBeforeMidnight = new Date(2026, 0, 14, 23, 30).toISOString();
    expect(localIsoDateFromInstant(justAfterMidnight)).toBe('2026-01-15');
    expect(localIsoDateFromInstant(justBeforeMidnight)).toBe('2026-01-14');
  });

  it('devolve string vazia para instante inválido', () => {
    expect(localIsoDateFromInstant('não é data')).toBe('');
  });
});
