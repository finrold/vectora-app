// Funções puras de métricas corporais. Sem imports de React ou UI.

export type Sex = 'M' | 'F';
export type Goal = 'recomposicao' | 'cutting' | 'bulking';
export type WeightEntry = { date: string; weightKg: number }; // date: YYYY-MM-DD
export type MovingAveragePoint = { date: string; value: number };

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

type CalendarDate = { year: number; month: number; day: number };

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

// Interpreta YYYY-MM-DD por componentes e confere se a data existe no calendário.
// setUTCFullYear evita o mapeamento de anos 0-99 feito por Date.UTC.
function parseCalendarDate(value: string): CalendarDate | null {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) {
    return null;
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function compareCalendarDates(a: CalendarDate, b: CalendarDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

/** IMC = peso / (altura em metros)². Sem arredondamento. */
export function bmi(weightKg: number, heightCm: number): number | null {
  if (!isPositiveFinite(weightKg) || !isPositiveFinite(heightCm)) {
    return null;
  }
  return weightKg / (heightCm / 100) ** 2;
}

/**
 * Anos completos entre birthDate e referenceDate (ambas YYYY-MM-DD).
 * Retorna null para data inválida ou nascimento posterior à referência.
 */
export function ageInYears(birthDate: string, referenceDate: string): number | null {
  const birth = parseCalendarDate(birthDate);
  const reference = parseCalendarDate(referenceDate);
  if (!birth || !reference) {
    return null;
  }
  if (compareCalendarDates(birth, reference) > 0) {
    return null;
  }

  let years = reference.year - birth.year;
  const birthdayNotYetReached =
    reference.month < birth.month ||
    (reference.month === birth.month && reference.day < birth.day);
  if (birthdayNotYetReached) {
    years -= 1;
  }
  return years;
}

/** TMB pela fórmula de Mifflin-St Jeor, em kcal. Sem arredondamento. */
export function bmr(input: {
  weightKg: number;
  heightCm: number;
  sex: Sex | null | undefined;
  birthDate: string | null | undefined;
  referenceDate: string;
}): number | null {
  const { weightKg, heightCm, sex, birthDate, referenceDate } = input;
  if (!isPositiveFinite(weightKg) || !isPositiveFinite(heightCm)) {
    return null;
  }
  if (sex !== 'M' && sex !== 'F') {
    return null;
  }
  if (!birthDate) {
    return null;
  }
  const age = ageInYears(birthDate, referenceDate);
  if (age === null) {
    return null;
  }
  const sexOffset = sex === 'M' ? 5 : -161;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset;
}

export const PROTEIN_G_PER_KG: Record<Goal, number> = {
  recomposicao: 2.0,
  cutting: 2.2,
  bulking: 1.8,
};

/** Meta diária sugerida de proteína, em gramas inteiras. */
export function suggestedProteinG(weightKg: number, goal: Goal): number | null {
  if (!isPositiveFinite(weightKg)) {
    return null;
  }
  return Math.round(weightKg * PROTEIN_G_PER_KG[goal]);
}

function toDayNumber(date: CalendarDate): number {
  const probe = new Date(0);
  probe.setUTCFullYear(date.year, date.month - 1, date.day);
  return probe.getTime() / MS_PER_DAY;
}

/**
 * Média móvel de 7 dias corridos sobre os pesos.
 *
 * 1. Descarta entradas com peso inválido ou data fora de YYYY-MM-DD.
 * 2. Calcula a média diária de cada data distinta, em ordem crescente de data.
 * 3. Para cada dia d, faz a média simples das médias diárias em [d - 6, d].
 *
 * Retorna um ponto por data distinta válida e não altera a entrada.
 */
export function movingAverage7d(entries: readonly WeightEntry[]): MovingAveragePoint[] {
  const sumsByDate = new Map<string, { sum: number; count: number }>();
  for (const entry of entries) {
    if (!isPositiveFinite(entry.weightKg) || !parseCalendarDate(entry.date)) {
      continue;
    }
    const current = sumsByDate.get(entry.date) ?? { sum: 0, count: 0 };
    current.sum += entry.weightKg;
    current.count += 1;
    sumsByDate.set(entry.date, current);
  }

  const dailyPoints = [...sumsByDate.entries()]
    .map(([date, { sum, count }]) => {
      const calendarDate = parseCalendarDate(date) as CalendarDate;
      return { date, dayNumber: toDayNumber(calendarDate), value: sum / count };
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return dailyPoints.map((point) => {
    const windowStart = point.dayNumber - 6;
    let windowSum = 0;
    let windowCount = 0;
    for (const candidate of dailyPoints) {
      if (candidate.dayNumber >= windowStart && candidate.dayNumber <= point.dayNumber) {
        windowSum += candidate.value;
        windowCount += 1;
      }
    }
    return { date: point.date, value: windowSum / windowCount };
  });
}
