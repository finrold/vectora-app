// Regras puras do treino de força: validação, volume, dupla progressão e datas. Sem imports de React, UI ou Supabase.
import { parseDecimal } from './body-forms';

export type Focus = 'superior' | 'inferior' | 'fullbody';

export type TemplateItemInput = {
  targetSets: number;
  repMin: number;
  repMax: number;
  loadStepKg: number;
  restSeconds: number;
};

export type SetRecord = { setNumber: number; weightKg: number; reps: number };

export type ProgressionInput = {
  targetSets: number;
  repMin: number;
  repMax: number;
  loadStepKg: number;
};

export type ProgressionSuggestion =
  | { kind: 'no_history' }
  | { kind: 'increase'; loadKg: number; repsMin: number; repsMax: number }
  | { kind: 'maintain'; loadKg: number; repsMin: number; repsMax: number };

export type SessionSummary = { volumeKg: number; setCount: number };

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Partial<Record<string, string>> };

const REQUIRED_MESSAGE = 'Campo obrigatório';
const INVALID_MESSAGE = 'Valor inválido';
const INTEGER_TEXT_PATTERN = /^\d+$/;

function isIntegerIn(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Dupla progressão sobre as Séries da última Sessão Concluída com o exercício.
 * A carga de referência é a maior carga. As Séries de referência são as que têm essa carga.
 * Sobe a carga só quando há targetSets Séries de referência e todas atingem repMax.
 */
export function suggestDoubleProgression(
  lastSessionSets: SetRecord[],
  input: ProgressionInput,
): ProgressionSuggestion {
  if (lastSessionSets.length === 0) {
    return { kind: 'no_history' };
  }

  const reference = Math.max(...lastSessionSets.map((set) => set.weightKg));
  const referenceSets = lastSessionSets.filter((set) => set.weightKg === reference);
  const reachedTop = referenceSets.every((set) => set.reps >= input.repMax);
  const enoughSets = referenceSets.length >= input.targetSets;

  if (enoughSets && reachedTop) {
    return {
      kind: 'increase',
      loadKg: reference + input.loadStepKg,
      repsMin: input.repMin,
      repsMax: input.repMax,
    };
  }

  return {
    kind: 'maintain',
    loadKg: reference,
    repsMin: input.repMin,
    repsMax: input.repMax,
  };
}

/**
 * Volume em kg com duas casas e número de Séries.
 * A soma usa centavos inteiros para evitar erro de ponto flutuante.
 */
export function summarizeSession(sets: SetRecord[]): SessionSummary {
  let totalCents = 0;
  for (const set of sets) {
    totalCents += Math.round(set.weightKg * 100) * set.reps;
  }
  return { volumeKg: Math.round(totalCents) / 100, setCount: sets.length };
}

/** Próximo set_number do exercício na Sessão: o maior existente mais um, ou 1 para lista vazia. */
export function nextSetNumber(existingSetNumbers: number[]): number {
  return existingSetNumbers.length === 0 ? 1 : Math.max(...existingSetNumbers) + 1;
}

/**
 * Valida a entrada de uma Série. Carga aceita vírgula ou ponto, de 0 a 500 kg.
 * Repetições são inteiros de 1 a 100. RIR é opcional, de 0 a 5, e vira rpe = 10 - RIR.
 */
export function validateSetInput(input: {
  weightText: string;
  repsText: string;
  rirText: string;
}): ValidationResult<{ weightKg: number; reps: number; rpe: number | null }> {
  const errors: Partial<Record<string, string>> = {};

  let weightKg = 0;
  if (input.weightText.trim() === '') {
    errors.weightKg = REQUIRED_MESSAGE;
  } else {
    const parsed = parseDecimal(input.weightText);
    if (parsed === null || parsed < 0 || parsed > 500) {
      errors.weightKg = INVALID_MESSAGE;
    } else {
      weightKg = parsed === 0 ? 0 : parsed; // normaliza -0
    }
  }

  let reps = 0;
  if (input.repsText.trim() === '') {
    errors.reps = REQUIRED_MESSAGE;
  } else {
    const trimmed = input.repsText.trim();
    const parsed = INTEGER_TEXT_PATTERN.test(trimmed) ? Number(trimmed) : Number.NaN;
    if (!isIntegerIn(parsed, 1, 100)) {
      errors.reps = INVALID_MESSAGE;
    } else {
      reps = parsed;
    }
  }

  let rpe: number | null = null;
  if (input.rirText.trim() !== '') {
    const trimmed = input.rirText.trim();
    const parsed = INTEGER_TEXT_PATTERN.test(trimmed) ? Number(trimmed) : Number.NaN;
    if (!isIntegerIn(parsed, 0, 5)) {
      errors.rir = INVALID_MESSAGE;
    } else {
      rpe = rirToRpe(parsed);
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: { weightKg, reps, rpe } };
}

/** Valida um Item do Template com as faixas da spec. Ver a tabela de validação no design. */
export function validateTemplateItem(input: TemplateItemInput): ValidationResult<TemplateItemInput> {
  const errors: Partial<Record<string, string>> = {};

  if (!isIntegerIn(input.targetSets, 1, 10)) {
    errors.targetSets = INVALID_MESSAGE;
  }
  if (!isIntegerIn(input.repMin, 1, 30)) {
    errors.repMin = INVALID_MESSAGE;
  }
  if (!isIntegerIn(input.repMax, 1, 50)) {
    errors.repMax = INVALID_MESSAGE;
  } else if (isIntegerIn(input.repMin, 1, 30) && input.repMin > input.repMax) {
    errors.repMax = INVALID_MESSAGE;
  }
  if (!(input.loadStepKg >= 0.25 && input.loadStepKg <= 20)) {
    errors.loadStepKg = INVALID_MESSAGE;
  }
  if (!isIntegerIn(input.restSeconds, 0, 600)) {
    errors.restSeconds = INVALID_MESSAGE;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: input };
}

/** RIR (0 a 5) para rpe (5 a 10). */
export function rirToRpe(rir: number): number {
  return 10 - rir;
}

/** rpe (5 a 10) para RIR (0 a 5). Inverso de rirToRpe. */
export function rpeToRir(rpe: number): number {
  return 10 - rpe;
}

/**
 * Instante ISO do banco para AAAA-MM-DD no fuso do dispositivo.
 * Devolve '' se o instante não for uma data válida.
 */
export function localIsoDateFromInstant(instantIso: string): string {
  const date = new Date(instantIso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
