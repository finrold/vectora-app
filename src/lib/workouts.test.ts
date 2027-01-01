import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  discardSession,
  listExercises,
  recordSet,
  saveTemplate,
  startSession,
  type TemplateDraft,
} from './workouts';

// Cliente Supabase simulado: cada await de uma consulta consome a próxima resposta da fila.
const fake = vi.hoisted(() => ({
  responses: [] as { data?: unknown; error?: unknown }[],
  rpcResponses: [] as { data?: unknown; error?: unknown }[],
  calls: [] as { table: string; method: string; args: unknown[] }[],
  rpcCalls: [] as { name: string; args: Record<string, unknown> }[],
  userId: 'user-1' as string | null,
}));

vi.mock('./supabase', () => {
  const METHODS = [
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'is',
    'not',
    'order',
    'limit',
    'maybeSingle',
    'single',
  ];

  const makeBuilder = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of METHODS) {
      chain[method] = (...args: unknown[]) => {
        fake.calls.push({ table, method, args });
        return chain;
      };
    }
    chain.then = (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) => {
      const response = fake.responses.shift() ?? {};
      return Promise.resolve({ data: response.data ?? null, error: response.error ?? null }).then(
        onFulfilled,
        onRejected,
      );
    };
    return chain;
  };

  return {
    supabase: {
      from: (table: string) => makeBuilder(table),
      rpc: (name: string, args: Record<string, unknown>) => {
        fake.rpcCalls.push({ name, args });
        const response = fake.rpcResponses.shift() ?? {};
        return Promise.resolve({ data: response.data ?? null, error: response.error ?? null });
      },
      auth: {
        getSession: async () => ({
          data: { session: fake.userId === null ? null : { user: { id: fake.userId } } },
          error: null,
        }),
      },
    },
  };
});

const conflict = { code: '23505', message: 'duplicate key value violates unique constraint' };

const validDraft: TemplateDraft = {
  id: null,
  name: 'Superior A',
  focus: 'superior',
  items: [
    {
      exerciseId: 'ex-1',
      position: 0,
      targetSets: 3,
      repMin: 8,
      repMax: 12,
      loadStepKg: 2,
      restSeconds: 90,
    },
  ],
};

// Payloads enviados com insert, na ordem da chamada.
const insertPayloads = () =>
  fake.calls.filter((call) => call.method === 'insert').map((call) => call.args[0] as Record<string, unknown>);

beforeEach(() => {
  fake.responses.length = 0;
  fake.rpcResponses.length = 0;
  fake.calls.length = 0;
  fake.rpcCalls.length = 0;
  fake.userId = 'user-1';
});

describe('startSession', () => {
  it('copia o foco do Template e preenche user_id com a sessão local', async () => {
    fake.responses.push(
      { data: { focus: 'inferior' } },
      { data: { id: 's1', focus: 'inferior' } },
    );

    const session = await startSession('tpl-1');

    expect(session.id).toBe('s1');
    const [payload] = insertPayloads();
    expect(payload).toMatchObject({ user_id: 'user-1', template_id: 'tpl-1', focus: 'inferior' });
    expect(typeof payload.started_at).toBe('string');
    expect(new Date(payload.started_at as string).toISOString()).toBe(payload.started_at);
  });

  it('devolve a Sessão em Andamento quando o índice único recusa uma segunda', async () => {
    fake.responses.push(
      { data: { focus: 'superior' } },
      { error: conflict },
      { data: { id: 'open-1' } },
    );

    const session = await startSession('tpl-1');

    expect(session.id).toBe('open-1');
  });

  it('propaga o erro quando o conflito não tem Sessão em Andamento para devolver', async () => {
    fake.responses.push({ data: { focus: 'superior' } }, { error: conflict }, { data: null });

    await expect(startSession('tpl-1')).rejects.toMatchObject({ code: '23505' });
  });
});

describe('recordSet', () => {
  it('relê o maior set_number e grava o próximo', async () => {
    fake.responses.push({ data: [{ set_number: 1 }] }, { data: { id: 'set-2', set_number: 2 } });

    await recordSet('s1', 'ex-1', { weightKg: 22.5, reps: 10, rpe: 8 });

    const [payload] = insertPayloads();
    expect(payload).toMatchObject({
      session_id: 's1',
      user_id: 'user-1',
      exercise_id: 'ex-1',
      set_number: 2,
      weight_kg: 22.5,
      reps: 10,
      rpe: 8,
    });
  });

  it('tenta uma vez de novo em conflito de set_number, com o número relido', async () => {
    fake.responses.push(
      { data: [{ set_number: 1 }] },
      { error: conflict },
      { data: [{ set_number: 1 }, { set_number: 2 }] },
      { data: { id: 'set-3', set_number: 3 } },
    );

    const saved = await recordSet('s1', 'ex-1', { weightKg: 0, reps: 12, rpe: null });

    expect(saved.set_number).toBe(3);
    const numbers = insertPayloads().map((payload) => payload.set_number);
    expect(numbers).toEqual([2, 3]);
  });

  it('falha depois da segunda tentativa em conflito, com o erro do Supabase', async () => {
    fake.responses.push(
      { data: [] },
      { error: conflict },
      { data: [] },
      { error: conflict },
    );

    await expect(recordSet('s1', 'ex-1', { weightKg: 10, reps: 5, rpe: null })).rejects.toMatchObject({
      code: '23505',
    });
    expect(insertPayloads()).toHaveLength(2);
  });
});

describe('saveTemplate', () => {
  it('envia os itens à RPC em snake_case e sem user_id', async () => {
    fake.rpcResponses.push({ data: 'tpl-new' });

    const id = await saveTemplate(validDraft);

    expect(id).toBe('tpl-new');
    expect(fake.rpcCalls).toHaveLength(1);
    expect(fake.rpcCalls[0].name).toBe('save_workout_template');
    expect(fake.rpcCalls[0].args).toEqual({
      p_template_id: null,
      p_name: 'Superior A',
      p_focus: 'superior',
      p_items: [
        {
          exercise_id: 'ex-1',
          position: 0,
          target_sets: 3,
          rep_min: 8,
          rep_max: 12,
          load_step_kg: 2,
          rest_seconds: 90,
        },
      ],
    });
    expect(JSON.stringify(fake.rpcCalls[0].args)).not.toContain('user_id');
  });

  it('não chama a RPC quando um Item está fora da faixa', async () => {
    const draft = { ...validDraft, items: [{ ...validDraft.items[0], repMin: 12, repMax: 8 }] };

    await expect(saveTemplate(draft)).rejects.toThrow(/Item inválido/);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it('não chama a RPC com nome em branco', async () => {
    await expect(saveTemplate({ ...validDraft, name: '   ' })).rejects.toThrow(/Nome/);
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

describe('discardSession', () => {
  it('apaga só Sessões em Andamento', async () => {
    fake.responses.push({ data: null });

    await discardSession('s1');

    const methods = fake.calls.filter((call) => call.table === 'workout_sessions');
    expect(methods.map((call) => call.method)).toEqual(['delete', 'eq', 'is']);
    expect(methods[2].args).toEqual(['finished_at', null]);
  });
});

describe('erros do Supabase', () => {
  it('relança o mesmo objeto de erro da consulta', async () => {
    const error = { code: '42501', message: 'new row violates row-level security policy' };
    fake.responses.push({ error });

    const rejection = await listExercises().catch((reason: unknown) => reason);

    expect(rejection).toBe(error);
  });
});
