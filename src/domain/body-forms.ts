// Parse e validação puros dos formulários de perfil e medição. Sem imports de React ou UI.

import type { Goal, Sex } from './metrics';

export type MeasurementSource = 'balanca' | 'bioimpedancia';

export type ProfileFormInput = {
  displayName: string;
  sex: Sex | null;
  birthDate: string;
  heightCm: string;
  goal: Goal;
  dailyKcalTarget: string;
  dailyProteinTargetG: string;
};

export type ProfilePayload = {
  display_name: string;
  sex: Sex | null;
  birth_date: string | null;
  height_cm: number | null;
  goal: Goal;
  daily_kcal_target: number | null;
  daily_protein_target_g: number | null;
};

export type MeasurementFormInput = {
  measuredAt: string;
  weightKg: string;
  waistCm: string;
  bodyFatPct: string;
  leanMassKg: string;
  visceralFat: string;
  bmrKcal: string;
  source: MeasurementSource;
  notes: string;
};

export type MeasurementPayload = {
  measured_at: string;
  weight_kg: number;
  waist_cm: number | null;
  body_fat_pct: number | null;
  lean_mass_kg: number | null;
  visceral_fat: number | null;
  bmr_kcal: number | null;
  source: MeasurementSource;
  notes: string | null;
};

export type ValidationResult<T, F extends string> =
  | { ok: true; value: T }
  | { ok: false; errors: Partial<Record<F, string>> };

const REQUIRED_MESSAGE = 'Campo obrigatório';
const INVALID_MESSAGE = 'Valor inválido';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_PATTERN = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

function isBlank(text: string): boolean {
  return text.trim() === '';
}

type OptionalResult = number | null | 'invalid';

// Campo opcional: em branco retorna null; número que não passa no predicado retorna 'invalid'.
function optionalNumber(text: string, accept: (value: number) => boolean): OptionalResult {
  if (isBlank(text)) {
    return null;
  }
  const value = parseDecimal(text);
  if (value === null || !accept(value)) {
    return 'invalid';
  }
  return value;
}

function inRange(min: number, max: number): (value: number) => boolean {
  return (value) => value >= min && value <= max;
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

/**
 * Converte texto decimal em número. Aceita vírgula ou ponto.
 * Retorna null para texto vazio ou que não seja número.
 */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL_PATTERN.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/**
 * Exige o formato YYYY-MM-DD e a existência real da data no calendário.
 * Rejeita, por exemplo, 2026-02-31 e 2026-13-01.
 */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  // setUTCFullYear evita o mapeamento de anos 0-99 feito por Date.UTC.
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

const BR_DATE_PATTERN = /^\d{2}-\d{2}-\d{4}$/;

/**
 * Converte dd-mm-aaaa em AAAA-MM-DD. Remove espaços das pontas.
 * Devolve null se o formato não bate ou se a data não existe no calendário.
 */
export function brDateToIso(text: string): string | null {
  const trimmed = text.trim();
  if (!BR_DATE_PATTERN.test(trimmed)) {
    return null;
  }
  const day = trimmed.slice(0, 2);
  const month = trimmed.slice(3, 5);
  const year = trimmed.slice(6, 10);
  const iso = `${year}-${month}-${day}`;
  return isValidIsoDate(iso) ? iso : null;
}

/**
 * Converte AAAA-MM-DD em dd-mm-aaaa. Texto que não é data ISO válida volta sem alteração.
 */
export function isoToBrDate(iso: string): string {
  if (!isValidIsoDate(iso)) {
    return iso;
  }
  const year = iso.slice(0, 4);
  const month = iso.slice(5, 7);
  const day = iso.slice(8, 10);
  return `${day}-${month}-${year}`;
}

export function emptyMeasurementForm(today: string): MeasurementFormInput {
  return {
    measuredAt: isoToBrDate(today),
    weightKg: '',
    waistCm: '',
    bodyFatPct: '',
    leanMassKg: '',
    visceralFat: '',
    bmrKcal: '',
    source: 'balanca',
    notes: '',
  };
}

/**
 * Valida o perfil. Nome é obrigatório. Altura, data de nascimento e metas são opcionais.
 * Campos opcionais em branco viram null. displayName é gravado com trim().
 */
export function validateProfileForm(
  input: ProfileFormInput,
  today: string,
): ValidationResult<ProfilePayload, keyof ProfileFormInput> {
  const errors: Partial<Record<keyof ProfileFormInput, string>> = {};

  if (isBlank(input.displayName)) {
    errors.displayName = REQUIRED_MESSAGE;
  }

  const height = optionalNumber(input.heightCm, inRange(100, 250));
  if (height === 'invalid') {
    errors.heightCm = INVALID_MESSAGE;
  }

  let birthDate: string | null = null;
  if (!isBlank(input.birthDate)) {
    const isoBirth = brDateToIso(input.birthDate);
    if (isoBirth !== null && isoBirth <= today) {
      birthDate = isoBirth;
    } else {
      errors.birthDate = INVALID_MESSAGE;
    }
  }

  const kcalTarget = optionalNumber(input.dailyKcalTarget, isPositiveInteger);
  if (kcalTarget === 'invalid') {
    errors.dailyKcalTarget = INVALID_MESSAGE;
  }

  const proteinTarget = optionalNumber(input.dailyProteinTargetG, isPositiveInteger);
  if (proteinTarget === 'invalid') {
    errors.dailyProteinTargetG = INVALID_MESSAGE;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      display_name: input.displayName.trim(),
      sex: input.sex,
      birth_date: birthDate,
      height_cm: asNumberOrNull(height),
      goal: input.goal,
      daily_kcal_target: asNumberOrNull(kcalTarget),
      daily_protein_target_g: asNumberOrNull(proteinTarget),
    },
  };
}

// Converte o resultado de optionalNumber em número ou null. Após a checagem de erros, 'invalid' não ocorre.
function asNumberOrNull(result: OptionalResult): number | null {
  return result === 'invalid' ? null : result;
}

// Coluna numeric(4,1) de visceral_fat: arredonda para uma casa decimal.
function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Valida uma nova medição. Data e peso são obrigatórios; o restante é opcional.
 * Campos opcionais em branco viram null. Decimais aceitam vírgula ou ponto.
 */
export function validateMeasurementForm(
  input: MeasurementFormInput,
  today: string,
): ValidationResult<MeasurementPayload, keyof MeasurementFormInput> {
  const errors: Partial<Record<keyof MeasurementFormInput, string>> = {};

  let measuredAt: string | null = null;
  if (isBlank(input.measuredAt)) {
    errors.measuredAt = REQUIRED_MESSAGE;
  } else {
    const isoMeasured = brDateToIso(input.measuredAt);
    if (isoMeasured === null || isoMeasured > today) {
      errors.measuredAt = INVALID_MESSAGE;
    } else {
      measuredAt = isoMeasured;
    }
  }

  let weight: number | null = null;
  if (isBlank(input.weightKg)) {
    errors.weightKg = REQUIRED_MESSAGE;
  } else {
    const parsed = parseDecimal(input.weightKg);
    if (parsed === null || !inRange(20, 400)(parsed)) {
      errors.weightKg = INVALID_MESSAGE;
    } else {
      weight = parsed;
    }
  }

  const waist = optionalNumber(input.waistCm, inRange(30, 250));
  if (waist === 'invalid') {
    errors.waistCm = INVALID_MESSAGE;
  }

  const bodyFat = optionalNumber(input.bodyFatPct, inRange(1, 80));
  if (bodyFat === 'invalid') {
    errors.bodyFatPct = INVALID_MESSAGE;
  }

  const leanMass = optionalNumber(input.leanMassKg, (value) => value > 0 && value < 1000);
  if (leanMass === 'invalid') {
    errors.leanMassKg = INVALID_MESSAGE;
  }

  const visceral = optionalNumber(input.visceralFat, (value) => {
    const rounded = roundOneDecimal(value);
    return rounded > 0 && rounded < 1000;
  });
  if (visceral === 'invalid') {
    errors.visceralFat = INVALID_MESSAGE;
  }

  const bmrKcal = optionalNumber(input.bmrKcal, isPositiveInteger);
  if (bmrKcal === 'invalid') {
    errors.bmrKcal = INVALID_MESSAGE;
  }

  const notes = input.notes.trim();

  if (Object.keys(errors).length > 0 || weight === null || measuredAt === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      measured_at: measuredAt,
      weight_kg: weight,
      waist_cm: asNumberOrNull(waist),
      body_fat_pct: asNumberOrNull(bodyFat),
      lean_mass_kg: asNumberOrNull(leanMass),
      visceral_fat: visceral === 'invalid' || visceral === null ? null : roundOneDecimal(visceral),
      bmr_kcal: asNumberOrNull(bmrKcal),
      source: input.source,
      notes: notes === '' ? null : notes,
    },
  };
}
