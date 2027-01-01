import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as fc from 'fast-check';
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
  type PresetProgram,
} from './workout-presets';
import type { Goal } from './metrics';

const RUNS = { numRuns: 100 };
const SEED_PATH = fileURLToPath(new URL('../db/seed-exercises.sql', import.meta.url));

function seedNames(): string[] {
  const sql = readFileSync(SEED_PATH, 'utf8');
  return [...sql.matchAll(/^\s*\('([^']+)',/gm)].map((match) => match[1]);
}

const CATALOG_NAMES = seedNames();
const GOALS: (Goal | null)[] = ['recomposicao', 'cutting', 'bulking', null];

function programNames(program: PresetProgram): string[] {
  return [...new Set(program.templates.flatMap((t) => t.items.map((i) => i.exerciseName)))];
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

// Nome do catálogo com espaços nas pontas e, opcionalmente, em forma NFD.
const nameVariant = fc
  .tuple(fc.constantFrom(...CATALOG_NAMES), fc.nat({ max: 3 }), fc.nat({ max: 3 }), fc.boolean())
  .map(([name, leading, trailing, decompose]) => {
    const base = decompose ? name.normalize('NFD') : name.normalize('NFC');
    return ' '.repeat(leading) + base + ' '.repeat(trailing);
  });

describe('workout-presets (propriedades)', () => {
  it('Property 1: resolução completa mapeia nomes em ids', () => {
    // Feature: 02b-workout-presets, Property 1: resolução completa mapeia nomes em ids
    fc.assert(
      fc.property(
        fc.constantFrom(...PRESET_PROGRAMS),
        fc.array(fc.string({ minLength: 1, maxLength: 12 }), { maxLength: 5 }),
        (program, extraNames) => {
          const names = programNames(program);
          const catalog: ExerciseRef[] = [
            ...names.map((name, index) => ({ id: `p-${index}`, name })),
            ...extraNames.map((name, index) => ({ id: `x-${index}`, name: `Extra ${name} ${index}` })),
          ];
          const result = resolveProgram(program, catalog);

          expect(result.canApply).toBe(true);
          expect(result.warnings).toEqual([]);
          expect(result.drafts).toHaveLength(program.templates.length);

          program.templates.forEach((template, tIndex) => {
            const draft = result.drafts[tIndex];
            expect(draft.id).toBeNull();
            expect(draft.name).toBe(template.name);
            expect(draft.focus).toBe(template.focus);
            expect(draft.items).toHaveLength(template.items.length);
            template.items.forEach((presetItem, position) => {
              const resolved = draft.items[position];
              const expectedId = `p-${names.indexOf(presetItem.exerciseName)}`;
              expect(resolved.exerciseId).toBe(expectedId);
              expect(resolved.position).toBe(position);
              expect(resolved.targetSets).toBe(presetItem.targetSets);
              expect(resolved.repMin).toBe(presetItem.repMin);
              expect(resolved.repMax).toBe(presetItem.repMax);
              expect(resolved.loadStepKg).toBe(presetItem.loadStepKg);
              expect(resolved.restSeconds).toBe(presetItem.restSeconds);
            });
          });
        },
      ),
      RUNS,
    );
  });

  it('Property 2: avisos correspondem exatamente aos exercícios ausentes', () => {
    // Feature: 02b-workout-presets, Property 2: avisos correspondem exatamente aos exercícios ausentes
    fc.assert(
      fc.property(
        fc.constantFrom(...PRESET_PROGRAMS),
        fc.subarray(CATALOG_NAMES),
        (program, present) => {
          const catalog = present.map((name, index) => ({ id: `id-${index}`, name }));
          const result = resolveProgram(program, catalog);
          const presentSet = new Set(present);

          const expected = program.templates
            .flatMap((t) => t.items.filter((i) => !presentSet.has(i.exerciseName)).map((i) => `${t.name}|${i.exerciseName}`))
            .sort();
          const actual = result.warnings.map((w) => `${w.templateName}|${w.exerciseName}`).sort();
          expect(actual).toEqual(expected);

          for (const warning of result.warnings) {
            expect(warning.message).toContain(warning.exerciseName);
            expect(warning.message).toContain(warning.templateName);
          }
          expect(result.canApply).toBe(result.warnings.length === 0);
        },
      ),
      RUNS,
    );
  });

  it('Property 3: o resolver é puro', () => {
    // Feature: 02b-workout-presets, Property 3: o resolver é puro
    fc.assert(
      fc.property(fc.constantFrom(...PRESET_PROGRAMS), fc.subarray(CATALOG_NAMES), (program, present) => {
        const frozenProgram = deepFreeze(structuredClone(program));
        const originalProgram = structuredClone(program);
        const catalog = deepFreeze(present.map((name, index) => ({ id: `id-${index}`, name })));
        const originalCatalog = structuredClone(catalog);

        const first = resolveProgram(frozenProgram, catalog);
        const second = resolveProgram(frozenProgram, catalog);

        expect(first).toEqual(second);
        expect(frozenProgram).toEqual(originalProgram);
        expect(catalog).toEqual(originalCatalog);
      }),
      RUNS,
    );
  });

  it('Property 4: ordenação por Objetivo é uma partição estável', () => {
    // Feature: 02b-workout-presets, Property 4: ordenação por Objetivo é uma partição estável
    fc.assert(
      fc.property(fc.constantFrom(...GOALS), (goal) => {
        const sorted = sortProgramsForGoal(PRESET_PROGRAMS, goal);

        // Permutação do catálogo.
        expect([...sorted.map((p) => p.id)].sort()).toEqual(PRESET_PROGRAMS.map((p) => p.id).sort());

        if (goal === null) {
          expect(sorted.map((p) => p.id)).toEqual(PRESET_PROGRAMS.map((p) => p.id));
          return;
        }

        const recommended = sorted.filter((p) => isRecommended(p, goal));
        const others = sorted.filter((p) => !isRecommended(p, goal));
        // Recomendados antes de não recomendados.
        expect(sorted.slice(0, recommended.length).map((p) => p.id)).toEqual(recommended.map((p) => p.id));
        expect(others.map((p) => p.id)).toEqual(sorted.slice(recommended.length).map((p) => p.id));
        // Estável: cada grupo segue a ordem original.
        const originalOrder = PRESET_PROGRAMS.map((p) => p.id);
        const indexOf = (id: string) => originalOrder.indexOf(id);
        for (const group of [recommended, others]) {
          const indexes = group.map((p) => indexOf(p.id));
          expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
        }
      }),
      RUNS,
    );
  });

  it('Property 5: o plano de aplicação particiona os rascunhos pelos nomes existentes', () => {
    // Feature: 02b-workout-presets, Property 5: o plano de aplicação particiona os rascunhos pelos nomes existentes
    const draftNames = fc.array(nameVariant, { maxLength: 8 });
    fc.assert(
      fc.property(draftNames, fc.array(nameVariant, { maxLength: 8 }), (names, existing) => {
        const drafts: PresetDraft[] = names.map((name) => ({ id: null, name, focus: 'fullbody', items: [] }));
        const plan = planApplication(drafts, existing);

        expect(plan.toSave.length + plan.skipped.length).toBe(drafts.length);
        expect(new Set([...plan.toSave, ...plan.skipped])).toEqual(new Set(drafts));
        // Ordem preservada dentro de cada lista.
        expect(plan.toSave).toEqual(drafts.filter((d) => plan.toSave.includes(d)));
        expect(plan.skipped).toEqual(drafts.filter((d) => plan.skipped.includes(d)));

        const existingSet = new Set(existing.map(normalizeName));
        for (const draft of drafts) {
          expect(plan.skipped.includes(draft)).toBe(existingSet.has(normalizeName(draft.name)));
        }
        expect(plan.toSave.length === 0).toBe(drafts.every((d) => existingSet.has(normalizeName(d.name))));
      }),
      RUNS,
    );
  });

  it('Property 6: a aplicação é sequencial e para no primeiro erro', async () => {
    // Feature: 02b-workout-presets, Property 6: a aplicação é sequencial e para no primeiro erro
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 6 }).chain((n) =>
          fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n })),
        ),
        async ([n, k]) => {
          const drafts: PresetDraft[] = Array.from({ length: n }, (_, i) => ({
            id: null,
            name: `Ficha ${i}`,
            focus: 'fullbody',
            items: [],
          }));
          const calls: PresetDraft[] = [];
          let inFlight = 0;
          let maxInFlight = 0;
          const save = async (draft: PresetDraft) => {
            inFlight += 1;
            maxInFlight = Math.max(maxInFlight, inFlight);
            calls.push(draft);
            const callIndex = calls.length - 1;
            await Promise.resolve();
            inFlight -= 1;
            if (callIndex === k) {
              throw new Error('falha simulada');
            }
          };

          const result = await applyDrafts(drafts, save);

          const expectedCalls = drafts.slice(0, Math.min(k, n - 1) + 1);
          if (n === 0) {
            expect(calls).toEqual([]);
          } else {
            expect(calls).toEqual(k < n ? expectedCalls : drafts);
          }
          expect(maxInFlight).toBeLessThanOrEqual(1);

          if (k < n) {
            expect(result.savedCount).toBe(k);
            expect(result.error).not.toBeNull();
          } else {
            expect(result.savedCount).toBe(n);
            expect(result.error).toBeNull();
          }
        },
      ),
      RUNS,
    );
  });
});
