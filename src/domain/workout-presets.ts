// Modelos prontos de treino: catálogo, resolução de nomes em ids, ordenação por Objetivo e aplicação.
// Sem imports de React, UI ou Supabase. A gravação entra como parâmetro em applyDrafts.
import type { Goal } from './metrics';
import type { Focus, TemplateItemInput } from './workouts';

export type PresetLevel = 'iniciante' | 'intermediario';

// Item do catálogo: faixas de TemplateItemInput mais o nome do exercício.
export type PresetItem = TemplateItemInput & { exerciseName: string };

export type PresetTemplate = { name: string; focus: Focus; items: PresetItem[] };

export type PresetProgram = {
  id: string;
  name: string;
  description: string;
  level: PresetLevel;
  daysPerWeek: number;
  recommendedGoals: Goal[];
  templates: PresetTemplate[];
};

// Catálogo de exercícios reduzido ao que o resolver usa.
export type ExerciseRef = { id: string; name: string };

// Forma compatível com TemplateDraft de src/lib/workouts.ts.
export type PresetDraftItem = TemplateItemInput & { exerciseId: string; position: number };
export type PresetDraft = { id: null; name: string; focus: Focus; items: PresetDraftItem[] };

export type PresetWarning = { templateName: string; exerciseName: string; message: string };

export type ResolvedProgram = {
  drafts: PresetDraft[];
  warnings: PresetWarning[];
  canApply: boolean; // true se e somente se warnings está vazio
};

export type ApplicationPlan = { toSave: PresetDraft[]; skipped: PresetDraft[] };

export type ApplyResult = { savedCount: number; error: unknown | null };

type ParamProfile = Pick<TemplateItemInput, 'targetSets' | 'repMin' | 'repMax' | 'loadStepKg' | 'restSeconds'>;

// Perfis de parâmetros. Cada item do catálogo parte de um deles e pode trocar campos.
const PROFILE = {
  pesado: { targetSets: 3, repMin: 6, repMax: 10, loadStepKg: 2.5, restSeconds: 150 },
  composto: { targetSets: 3, repMin: 8, repMax: 12, loadStepKg: 2, restSeconds: 90 },
  isolador: { targetSets: 3, repMin: 10, repMax: 15, loadStepKg: 1, restSeconds: 60 },
  corporal: { targetSets: 3, repMin: 12, repMax: 20, loadStepKg: 1, restSeconds: 60 },
} satisfies Record<string, ParamProfile>;

function item(exerciseName: string, profile: ParamProfile, overrides: Partial<ParamProfile> = {}): PresetItem {
  return { exerciseName, ...profile, ...overrides };
}

export const PRESET_PROGRAMS: readonly PresetProgram[] = [
  {
    id: 'full-body-3x',
    name: 'Full Body 3x',
    description: 'Três treinos de corpo inteiro por semana, com rodízio de exercícios. Bom para começar.',
    level: 'iniciante',
    daysPerWeek: 3,
    recommendedGoals: ['recomposicao', 'cutting'],
    templates: [
      {
        name: 'Full Body 3x - A',
        focus: 'fullbody',
        items: [
          item('Agachamento livre com barra', PROFILE.pesado),
          item('Supino reto com barra', PROFILE.pesado),
          item('Remada curvada com barra', PROFILE.pesado),
          item('Desenvolvimento com halteres', PROFILE.composto),
          item('Abdominal supra no solo', PROFILE.corporal),
        ],
      },
      {
        name: 'Full Body 3x - B',
        focus: 'fullbody',
        items: [
          item('Leg press 45', PROFILE.composto, { loadStepKg: 5 }),
          item('Supino inclinado com halteres', PROFILE.composto),
          item('Puxada frente na polia', PROFILE.composto),
          item('Stiff com halteres', PROFILE.pesado),
          item('Elevação lateral com halteres', PROFILE.isolador),
          item('Abdominal na polia', PROFILE.corporal),
        ],
      },
      {
        name: 'Full Body 3x - C',
        focus: 'fullbody',
        items: [
          item('Agachamento búlgaro com halteres', PROFILE.composto),
          item('Flexão de braço', PROFILE.corporal),
          item('Remada sentada no cabo', PROFILE.composto),
          item('Hip thrust com barra', PROFILE.composto, { loadStepKg: 5 }),
          item('Rosca alternada com halteres', PROFILE.isolador),
          item('Tríceps na polia', PROFILE.isolador),
          item('Elevação de panturrilha em pé', PROFILE.isolador, { loadStepKg: 5 }),
        ],
      },
    ],
  },
  {
    id: 'upper-lower-4x',
    name: 'Upper/Lower 4x',
    description: 'Quatro treinos por semana, alternando superior e inferior duas vezes.',
    level: 'intermediario',
    daysPerWeek: 4,
    recommendedGoals: ['recomposicao', 'bulking'],
    templates: [
      {
        name: 'Upper/Lower 4x - Superior A',
        focus: 'superior',
        items: [
          item('Supino reto com barra', PROFILE.pesado),
          item('Remada curvada com barra', PROFILE.pesado),
          item('Desenvolvimento com halteres', PROFILE.composto),
          item('Puxada frente na polia', PROFILE.composto),
          item('Rosca direta com barra', PROFILE.isolador),
          item('Tríceps na polia', PROFILE.isolador),
        ],
      },
      {
        name: 'Upper/Lower 4x - Inferior A',
        focus: 'inferior',
        items: [
          item('Agachamento livre com barra', PROFILE.pesado),
          item('Stiff com halteres', PROFILE.pesado),
          item('Leg press 45', PROFILE.composto, { loadStepKg: 5 }),
          item('Mesa flexora', PROFILE.isolador),
          item('Elevação de panturrilha em pé', PROFILE.isolador, { loadStepKg: 5 }),
          item('Abdominal na polia', PROFILE.corporal),
        ],
      },
      {
        name: 'Upper/Lower 4x - Superior B',
        focus: 'superior',
        items: [
          item('Supino inclinado com halteres', PROFILE.composto),
          item('Remada sentada no cabo', PROFILE.composto),
          item('Desenvolvimento na máquina', PROFILE.composto),
          item('Barra fixa', PROFILE.composto, { repMin: 5, repMax: 10 }),
          item('Elevação lateral com halteres', PROFILE.isolador),
          item('Rosca alternada com halteres', PROFILE.isolador),
        ],
      },
      {
        name: 'Upper/Lower 4x - Inferior B',
        focus: 'inferior',
        items: [
          item('Stiff com barra', PROFILE.pesado),
          item('Agachamento búlgaro com halteres', PROFILE.composto),
          item('Hip thrust com barra', PROFILE.composto, { loadStepKg: 5 }),
          item('Cadeira extensora', PROFILE.isolador),
          item('Elevação de panturrilha em pé', PROFILE.isolador, { loadStepKg: 5 }),
          item('Abdominal supra no solo', PROFILE.corporal),
        ],
      },
    ],
  },
  {
    id: 'push-pull-legs-abc',
    name: 'Push/Pull/Legs ABC',
    description: 'Três treinos por semana: empurrar, puxar e pernas. Pede mais volume por grupo muscular.',
    level: 'intermediario',
    daysPerWeek: 3,
    recommendedGoals: ['bulking'],
    templates: [
      {
        name: 'Push/Pull/Legs ABC - Push',
        focus: 'superior',
        items: [
          item('Supino reto com barra', PROFILE.pesado),
          item('Supino inclinado com halteres', PROFILE.composto),
          item('Desenvolvimento com halteres', PROFILE.composto),
          item('Elevação lateral com halteres', PROFILE.isolador),
          item('Tríceps na polia', PROFILE.isolador),
          item('Mergulho no banco', PROFILE.corporal),
        ],
      },
      {
        name: 'Push/Pull/Legs ABC - Pull',
        focus: 'superior',
        items: [
          item('Barra fixa', PROFILE.composto, { repMin: 5, repMax: 10 }),
          item('Remada curvada com barra', PROFILE.pesado),
          item('Puxada frente na polia', PROFILE.composto),
          item('Remada sentada no cabo', PROFILE.composto),
          item('Rosca direta com barra', PROFILE.isolador),
          item('Rosca alternada com halteres', PROFILE.isolador),
        ],
      },
      {
        name: 'Push/Pull/Legs ABC - Legs',
        focus: 'inferior',
        items: [
          item('Agachamento livre com barra', PROFILE.pesado),
          item('Leg press 45', PROFILE.composto, { loadStepKg: 5 }),
          item('Stiff com barra', PROFILE.pesado),
          item('Mesa flexora', PROFILE.isolador),
          item('Cadeira extensora', PROFILE.isolador),
          item('Elevação de panturrilha em pé', PROFILE.isolador, { loadStepKg: 5 }),
          item('Abdominal na polia', PROFILE.corporal),
        ],
      },
    ],
  },
];

/** Normaliza nome para comparação: forma NFC e sem espaços nas pontas. */
export function normalizeName(name: string): string {
  return name.normalize('NFC').trim();
}

/**
 * Converte os nomes do programa em ids do catálogo de exercícios.
 * Item com nome ausente vira aviso e não entra no rascunho. Não altera as entradas.
 */
export function resolveProgram(program: PresetProgram, exercises: readonly ExerciseRef[]): ResolvedProgram {
  const idByName = new Map<string, string>();
  for (const exercise of exercises) {
    const key = normalizeName(exercise.name);
    if (!idByName.has(key)) {
      idByName.set(key, exercise.id);
    }
  }

  const drafts: PresetDraft[] = [];
  const warnings: PresetWarning[] = [];

  for (const template of program.templates) {
    const items: PresetDraftItem[] = [];
    for (const presetItem of template.items) {
      const exerciseId = idByName.get(normalizeName(presetItem.exerciseName));
      if (exerciseId === undefined) {
        warnings.push({
          templateName: template.name,
          exerciseName: presetItem.exerciseName,
          message: `Exercício "${presetItem.exerciseName}" não encontrado no catálogo (ficha "${template.name}").`,
        });
        continue;
      }
      items.push({
        targetSets: presetItem.targetSets,
        repMin: presetItem.repMin,
        repMax: presetItem.repMax,
        loadStepKg: presetItem.loadStepKg,
        restSeconds: presetItem.restSeconds,
        exerciseId,
        position: items.length,
      });
    }
    drafts.push({ id: null, name: template.name, focus: template.focus, items });
  }

  return { drafts, warnings, canApply: warnings.length === 0 };
}

/** Objetivo do programa está entre os recomendados. Objetivo nulo nunca é recomendado. */
export function isRecommended(program: PresetProgram, goal: Goal | null): boolean {
  return goal !== null && program.recommendedGoals.includes(goal);
}

/** Recomendados primeiro, cada grupo na ordem original. Com objetivo nulo, cópia na ordem original. */
export function sortProgramsForGoal(programs: readonly PresetProgram[], goal: Goal | null): PresetProgram[] {
  const recommended = programs.filter((program) => isRecommended(program, goal));
  const others = programs.filter((program) => !isRecommended(program, goal));
  return [...recommended, ...others];
}

/** Separa as fichas que ainda não existem (toSave) das que já existem pelo nome (skipped). */
export function planApplication(drafts: readonly PresetDraft[], existingNames: readonly string[]): ApplicationPlan {
  const existing = new Set(existingNames.map(normalizeName));
  const toSave: PresetDraft[] = [];
  const skipped: PresetDraft[] = [];
  for (const draft of drafts) {
    if (existing.has(normalizeName(draft.name))) {
      skipped.push(draft);
    } else {
      toSave.push(draft);
    }
  }
  return { toSave, skipped };
}

/**
 * Grava os rascunhos um a um, na ordem. Para no primeiro erro.
 * savedCount conta as gravações concluídas antes da falha.
 */
export async function applyDrafts(
  drafts: readonly PresetDraft[],
  save: (draft: PresetDraft) => Promise<unknown>,
): Promise<ApplyResult> {
  let savedCount = 0;
  for (const draft of drafts) {
    try {
      await save(draft);
    } catch (error) {
      return { savedCount, error };
    }
    savedCount += 1;
  }
  return { savedCount, error: null };
}
