import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PRESET_PROGRAMS,
  applyDrafts,
  isRecommended,
  normalizeName,
  planApplication,
  resolveProgram,
  sortProgramsForGoal,
  type ExerciseRef,
  type PresetDraft,
} from './workout-presets';
import { validateTemplateItem } from './workouts';
import type { Goal } from './metrics';

const SEED_PATH = fileURLToPath(new URL('../db/seed-exercises.sql', import.meta.url));
const MODULE_PATH = fileURLToPath(new URL('./workout-presets.ts', import.meta.url));

const GOALS: Goal[] = ['recomposicao', 'cutting', 'bulking'];

function seedNames(): string[] {
  const sql = readFileSync(SEED_PATH, 'utf8');
  return [...sql.matchAll(/^\s*\('([^']+)',/gm)].map((match) => match[1]);
}

function catalogFrom(names: readonly string[]): ExerciseRef[] {
  return names.map((name, index) => ({ id: `id-${index}`, name }));
}

describe('catálogo de modelos prontos', () => {
  const names = seedNames();

  it('extrai 32 nomes do seed', () => {
    expect(names).toHaveLength(32);
  });

  it('todo exerciseName do catálogo existe no seed', () => {
    const known = new Set(names);
    for (const program of PRESET_PROGRAMS) {
      for (const template of program.templates) {
        for (const item of template.items) {
          expect(known.has(item.exerciseName), item.exerciseName).toBe(true);
        }
      }
    }
  });

  it('todo item passa em validateTemplateItem', () => {
    for (const program of PRESET_PROGRAMS) {
      for (const template of program.templates) {
        for (const item of template.items) {
          expect(validateTemplateItem(item).ok, `${template.name}: ${item.exerciseName}`).toBe(true);
        }
      }
    }
  });

  it('tem três programas com campos obrigatórios preenchidos', () => {
    expect(PRESET_PROGRAMS).toHaveLength(3);
    for (const program of PRESET_PROGRAMS) {
      expect(program.id).not.toBe('');
      expect(program.name).not.toBe('');
      expect(program.description).not.toBe('');
      expect(['iniciante', 'intermediario']).toContain(program.level);
      expect(program.daysPerWeek).toBeGreaterThan(0);
      expect(program.templates.length).toBeGreaterThan(0);
    }
  });

  it('ids de programa e nomes de ficha são únicos', () => {
    expect(new Set(PRESET_PROGRAMS.map((p) => p.id)).size).toBe(PRESET_PROGRAMS.length);
    const templateNames = PRESET_PROGRAMS.flatMap((p) => p.templates.map((t) => t.name));
    expect(new Set(templateNames).size).toBe(templateNames.length);
  });

  it('fichas e itens não são vazios e não repetem exercício na mesma ficha', () => {
    for (const program of PRESET_PROGRAMS) {
      for (const template of program.templates) {
        expect(template.items.length).toBeGreaterThan(0);
        const exerciseNames = template.items.map((item) => item.exerciseName);
        expect(new Set(exerciseNames).size, template.name).toBe(exerciseNames.length);
      }
    }
  });

  it('cada Objetivo tem ao menos um programa recomendado', () => {
    for (const goal of GOALS) {
      expect(PRESET_PROGRAMS.some((p) => isRecommended(p, goal)), goal).toBe(true);
    }
  });

  it('o arquivo do catálogo não importa React, UI, lib ou Supabase', () => {
    const source = readFileSync(MODULE_PATH, 'utf8');
    const importLines = source.split('\n').filter((line) => /^\s*import\b/.test(line));
    for (const line of importLines) {
      expect(line).not.toMatch(/react|@\/lib|supabase/);
    }
  });
});

describe('resolveProgram', () => {
  const program = PRESET_PROGRAMS[0];

  it('resolve todos os nomes com o catálogo completo', () => {
    const result = resolveProgram(program, catalogFrom(seedNames()));
    expect(result.canApply).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(result.drafts).toHaveLength(program.templates.length);
    const first = result.drafts[0];
    expect(first.id).toBeNull();
    expect(first.name).toBe('Full Body 3x - A');
    expect(first.items[0]).toMatchObject({ exerciseId: 'id-' + seedNames().indexOf('Agachamento livre com barra'), position: 0 });
  });

  it('avisa quando um exercício foi removido do catálogo e bloqueia a aplicação', () => {
    const catalog = catalogFrom(seedNames().filter((name) => name !== 'Supino reto com barra'));
    const result = resolveProgram(program, catalog);
    expect(result.canApply).toBe(false);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatchObject({
      templateName: 'Full Body 3x - A',
      exerciseName: 'Supino reto com barra',
    });
    expect(result.warnings[0].message).toContain('Supino reto com barra');
    expect(result.warnings[0].message).toContain('Full Body 3x - A');
  });

  it('compara nomes em forma NFD e com espaços nas pontas', () => {
    const nfd = 'Elevação lateral com halteres'.normalize('NFD');
    const catalog: ExerciseRef[] = [{ id: 'lateral', name: `  ${nfd}  ` }];
    const lateralProgram = PRESET_PROGRAMS[0].templates[1].items.find(
      (item) => item.exerciseName === 'Elevação lateral com halteres',
    );
    expect(lateralProgram).toBeDefined();
    const result = resolveProgram(
      { ...PRESET_PROGRAMS[0], templates: [{ name: 'X', focus: 'fullbody', items: [lateralProgram!] }] },
      catalog,
    );
    expect(result.canApply).toBe(true);
    expect(result.drafts[0].items[0].exerciseId).toBe('lateral');
  });

  it('normalizeName usa NFC e remove espaços nas pontas', () => {
    expect(normalizeName('  Leg press 45 ')).toBe('Leg press 45');
    expect(normalizeName('Elevação'.normalize('NFD'))).toBe('Elevação'.normalize('NFC'));
  });
});

describe('sortProgramsForGoal e isRecommended', () => {
  const ids = (programs: readonly { id: string }[]) => programs.map((p) => p.id);

  it('coloca recomendados primeiro para cada Objetivo', () => {
    expect(ids(sortProgramsForGoal(PRESET_PROGRAMS, 'recomposicao'))).toEqual([
      'full-body-3x',
      'upper-lower-4x',
      'push-pull-legs-abc',
    ]);
    expect(ids(sortProgramsForGoal(PRESET_PROGRAMS, 'cutting'))).toEqual([
      'full-body-3x',
      'upper-lower-4x',
      'push-pull-legs-abc',
    ]);
    expect(ids(sortProgramsForGoal(PRESET_PROGRAMS, 'bulking'))).toEqual([
      'upper-lower-4x',
      'push-pull-legs-abc',
      'full-body-3x',
    ]);
  });

  it('com objetivo nulo mantém a ordem do catálogo e não marca recomendados', () => {
    expect(ids(sortProgramsForGoal(PRESET_PROGRAMS, null))).toEqual(ids(PRESET_PROGRAMS));
    for (const program of PRESET_PROGRAMS) {
      expect(isRecommended(program, null)).toBe(false);
    }
  });
});

describe('planApplication', () => {
  const draft = (name: string): PresetDraft => ({ id: null, name, focus: 'fullbody', items: [] });

  it('trata nomes existentes com espaços diferentes como iguais', () => {
    const drafts = [draft('Full Body 3x - A'), draft('Full Body 3x - B')];
    const plan = planApplication(drafts, ['  Full Body 3x - A ']);
    expect(plan.skipped.map((d) => d.name)).toEqual(['Full Body 3x - A']);
    expect(plan.toSave.map((d) => d.name)).toEqual(['Full Body 3x - B']);
  });

  it('devolve toSave vazio quando todas as fichas já existem', () => {
    const drafts = [draft('X'), draft('Y')];
    const plan = planApplication(drafts, ['X', 'Y', 'Z']);
    expect(plan.toSave).toEqual([]);
    expect(plan.skipped).toHaveLength(2);
  });
});

describe('applyDrafts', () => {
  const drafts = [1, 2, 3].map((n) => ({ id: null as null, name: `Ficha ${n}`, focus: 'fullbody' as const, items: [] }));

  it('para na ficha 2 de 3 quando a gravação falha', async () => {
    const calls: string[] = [];
    const save = async (d: PresetDraft) => {
      calls.push(d.name);
      if (d.name === 'Ficha 2') {
        throw new Error('falha');
      }
    };
    const result = await applyDrafts(drafts, save);
    expect(calls).toEqual(['Ficha 1', 'Ficha 2']);
    expect(result.savedCount).toBe(1);
    expect(result.error).not.toBeNull();
  });

  it('grava todas e devolve erro nulo sem falhas', async () => {
    const result = await applyDrafts(drafts, async () => undefined);
    expect(result).toEqual({ savedCount: 3, error: null });
  });
});
