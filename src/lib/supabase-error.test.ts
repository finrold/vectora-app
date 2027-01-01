import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { throwSupabaseError, type SupabaseErrorLike } from './supabase-error';

const RUNS = { numRuns: 100 };

const optionalText = fc.option(fc.string({ maxLength: 40 }), { nil: undefined });
const nullableText = fc.option(fc.string({ maxLength: 40 }), { nil: null });

const errorArb: fc.Arbitrary<SupabaseErrorLike> = fc.record(
  {
    code: optionalText,
    message: fc.string({ maxLength: 60 }),
    details: nullableText,
    hint: nullableText,
  },
  { requiredKeys: ['message'] },
);

describe('throwSupabaseError', () => {
  const globals = globalThis as { __DEV__?: boolean };
  let previousDev: boolean | undefined;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    previousDev = globals.__DEV__;
    globals.__DEV__ = true;
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    globals.__DEV__ = previousDev;
    errorSpy.mockRestore();
  });

  // Feature: body-black-screen-fix, Property 5: Diagnóstico de erros do Supabase
  it('registra contexto e os quatro campos, e lança o mesmo objeto de erro', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 30 }), errorArb, (context, error) => {
        errorSpy.mockClear();

        let thrown: unknown;
        try {
          throwSupabaseError(context, error);
        } catch (caught) {
          thrown = caught;
        }

        expect(thrown).toBe(error);
        expect(errorSpy).toHaveBeenCalledTimes(1);
        const [message, fields] = errorSpy.mock.calls[0] as [string, Record<string, unknown>];
        expect(message).toContain(context);
        expect(fields).toEqual({
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        });
      }),
      RUNS,
    );
  });

  it('não registra nada fora de desenvolvimento e ainda lança o erro', () => {
    globals.__DEV__ = false;
    const error: SupabaseErrorLike = { message: 'falha', code: '42703' };
    expect(() => throwSupabaseError('profiles.select', error)).toThrow();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
