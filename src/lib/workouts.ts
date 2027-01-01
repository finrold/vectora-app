// Acesso ao Supabase do módulo de treino. Único módulo da spec que importa o cliente Supabase.
// A RLS isola os dados por auth.uid(). user_id vem da sessão local, nunca da UI.
// Todo erro do Supabase passa por throwSupabaseError com o rótulo workouts.<operação>.
import {
    nextSetNumber,
    summarizeSession,
    validateTemplateItem,
    type Focus,
    type SetRecord,
    type TemplateItemInput,
} from '../domain/workouts';
import { supabase } from './supabase';
import { throwSupabaseError, type SupabaseErrorLike } from './supabase-error';

export type ExerciseRow = {
  id: string;
  name: string;
  muscle_group: string;
  movement_pattern: string;
  equipment: string;
  is_lower_body: boolean;
};

// Linha de workout_template_items como o PostgREST devolve (snake_case).
export type TemplateItemRow = {
  id: string;
  template_id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  rep_min: number;
  rep_max: number;
  load_step_kg: number;
  rest_seconds: number;
};

export type Template = {
  id: string;
  user_id: string;
  name: string;
  focus: Focus;
  created_at: string;
  items: TemplateItemRow[];
};

// Item enviado pela UI. Os campos de faixa seguem TemplateItemInput do domínio.
export type TemplateDraftItem = TemplateItemInput & { exerciseId: string; position: number };

export type TemplateDraft = {
  id: string | null;
  name: string;
  focus: Focus;
  items: TemplateDraftItem[];
};

export type WorkoutSession = {
  id: string;
  user_id: string;
  template_id: string | null;
  focus: Focus;
  started_at: string;
  finished_at: string | null;
  notes: string | null;
};

export type SetLog = {
  id: string;
  session_id: string;
  user_id: string;
  exercise_id: string;
  substituted_from_id: string | null;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  created_at: string;
};

// Dados de uma Série já validados pelo domínio. rpe é 10 - RIR, ou null sem RIR.
export type SetInput = { weightKg: number; reps: number; rpe: number | null };

export type HistoryEntry = {
  id: string;
  startedAt: string;
  finishedAt: string;
  focus: Focus;
  templateName: string | null; // null quando a ficha foi removida
  setCount: number;
  volumeKg: number;
};

type HistoryRow = {
  id: string;
  started_at: string;
  finished_at: string;
  focus: Focus;
  workout_templates: { name: string } | null;
  workout_set_logs: { set_number: number; weight_kg: number; reps: number }[];
};

type TemplateRow = Omit<Template, 'items'> & { workout_template_items: TemplateItemRow[] };

const UNIQUE_VIOLATION = '23505';

// Converte a resposta do Supabase em dados ou lança o erro com o rótulo da operação.
// O cliente não tem tipos do banco gerados, então o formato de cada linha é declarado aqui, no tipo T.
function check<T>(operation: string, result: { data: unknown; error: SupabaseErrorLike | null }): T {
  if (result.error) {
    throwSupabaseError(`workouts.${operation}`, result.error);
  }
  return result.data as T;
}

// user_id sempre vem da sessão local do Supabase. Sem sessão, nada é gravado.
async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throwSupabaseError('workouts.currentUserId', error);
  }
  const userId = data.session?.user.id;
  if (!userId) {
    throwSupabaseError('workouts.currentUserId', { message: 'Sessão de login ausente' });
  }
  return userId;
}

// ---------- Catálogo ----------

export async function listExercises(): Promise<ExerciseRow[]> {
  const result = await supabase.from('exercises').select('*').order('muscle_group').order('name');
  return check<ExerciseRow[]>('listExercises', result);
}

// ---------- Templates ----------

export async function listTemplates(): Promise<Template[]> {
  const result = await supabase
    .from('workout_templates')
    .select('*, workout_template_items(*)')
    .order('name');
  const rows = check<TemplateRow[]>('listTemplates', result);
  return rows.map(({ workout_template_items, ...template }) => ({
    ...template,
    items: [...workout_template_items].sort((a, b) => a.position - b.position),
  }));
}

/**
 * Salva Template e Itens em uma chamada à RPC save_workout_template.
 * Itens inválidos pelo domínio não chegam ao banco. Devolve o id do Template gravado.
 */
export async function saveTemplate(draft: TemplateDraft): Promise<string> {
  const name = draft.name.trim();
  if (name === '') {
    throw new Error('Nome da ficha é obrigatório');
  }

  for (const item of draft.items) {
    const validation = validateTemplateItem(item);
    if (!validation.ok) {
      throw new Error(`Item inválido: ${Object.keys(validation.errors).join(', ')}`);
    }
  }

  const result = await supabase.rpc('save_workout_template', {
    p_template_id: draft.id,
    p_name: name,
    p_focus: draft.focus,
    p_items: draft.items.map((item) => ({
      exercise_id: item.exerciseId,
      position: item.position,
      target_sets: item.targetSets,
      rep_min: item.repMin,
      rep_max: item.repMax,
      load_step_kg: item.loadStepKg,
      rest_seconds: item.restSeconds,
    })),
  });
  return check<string>('saveTemplate', result);
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const result = await supabase.from('workout_templates').delete().eq('id', templateId);
  check<null>('deleteTemplate', result);
}

// ---------- Sessões ----------

export async function findOpenSession(): Promise<WorkoutSession | null> {
  const result = await supabase
    .from('workout_sessions')
    .select('*')
    .is('finished_at', null)
    .maybeSingle<WorkoutSession>();
  return check<WorkoutSession | null>('findOpenSession', result);
}

/**
 * Abre uma Sessão com o foco do Template. Se já existe uma Sessão em Andamento
 * (índice único parcial), devolve essa Sessão em vez de falhar.
 */
export async function startSession(templateId: string): Promise<WorkoutSession> {
  const userId = await currentUserId();

  const templateResult = await supabase
    .from('workout_templates')
    .select('focus')
    .eq('id', templateId)
    .maybeSingle<{ focus: Focus }>();
  const template = check<{ focus: Focus } | null>('startSession', templateResult);
  if (!template) {
    throwSupabaseError('workouts.startSession', { message: 'Ficha não encontrada' });
  }

  const insertResult = await supabase
    .from('workout_sessions')
    .insert({
      user_id: userId,
      template_id: templateId,
      focus: template.focus,
      started_at: new Date().toISOString(),
    })
    .select('*')
    .single<WorkoutSession>();

  if (insertResult.error?.code === UNIQUE_VIOLATION) {
    const open = await findOpenSession();
    if (open) {
      return open;
    }
  }
  return check<WorkoutSession>('startSession', insertResult);
}

export async function finishSession(sessionId: string): Promise<void> {
  const result = await supabase
    .from('workout_sessions')
    .update({ finished_at: new Date().toISOString() })
    .eq('id', sessionId)
    .is('finished_at', null);
  check<null>('finishSession', result);
}

// Apaga só Sessões em Andamento. As Séries saem em cascata pelo banco.
export async function discardSession(sessionId: string): Promise<void> {
  const result = await supabase
    .from('workout_sessions')
    .delete()
    .eq('id', sessionId)
    .is('finished_at', null);
  check<null>('discardSession', result);
}

// Sessões concluídas, da mais recente para a mais antiga, com contagem e volume.
export async function listHistory(): Promise<HistoryEntry[]> {
  const result = await supabase
    .from('workout_sessions')
    .select(
      'id, started_at, finished_at, focus, workout_templates(name), workout_set_logs(set_number, weight_kg, reps)',
    )
    .not('finished_at', 'is', null)
    .order('started_at', { ascending: false });
  const rows = check<HistoryRow[]>('listHistory', result);

  return rows.map((row) => {
    const sets: SetRecord[] = row.workout_set_logs.map((set) => ({
      setNumber: set.set_number,
      weightKg: set.weight_kg,
      reps: set.reps,
    }));
    const summary = summarizeSession(sets);
    return {
      id: row.id,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      focus: row.focus,
      templateName: row.workout_templates?.name ?? null,
      setCount: summary.setCount,
      volumeKg: summary.volumeKg,
    };
  });
}

// ---------- Séries ----------

export async function listSetsForSession(sessionId: string): Promise<SetLog[]> {
  const result = await supabase
    .from('workout_set_logs')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at')
    .order('set_number');
  return check<SetLog[]>('listSetsForSession', result);
}

async function insertSetAtNextNumber(
  userId: string,
  sessionId: string,
  exerciseId: string,
  input: SetInput,
) {
  const numbersResult = await supabase
    .from('workout_set_logs')
    .select('set_number')
    .eq('session_id', sessionId)
    .eq('exercise_id', exerciseId);
  const existing = check<{ set_number: number }[]>('recordSet', numbersResult);

  return supabase
    .from('workout_set_logs')
    .insert({
      session_id: sessionId,
      user_id: userId,
      exercise_id: exerciseId,
      set_number: nextSetNumber(existing.map((row) => row.set_number)),
      weight_kg: input.weightKg,
      reps: input.reps,
      rpe: input.rpe,
    })
    .select('*')
    .single<SetLog>();
}

/**
 * Grava uma Série com o próximo número do exercício na Sessão.
 * Em conflito de set_number (outro dispositivo gravou antes), relê e tenta uma vez.
 */
export async function recordSet(sessionId: string, exerciseId: string, input: SetInput): Promise<SetLog> {
  const userId = await currentUserId();

  let result = await insertSetAtNextNumber(userId, sessionId, exerciseId, input);
  if (result.error?.code === UNIQUE_VIOLATION) {
    result = await insertSetAtNextNumber(userId, sessionId, exerciseId, input);
  }
  return check<SetLog>('recordSet', result);
}

// Corrige carga, repetições e RPE de uma Série. Os números das demais Séries não mudam.
export async function updateSet(setId: string, input: SetInput): Promise<void> {
  const result = await supabase
    .from('workout_set_logs')
    .update({ weight_kg: input.weightKg, reps: input.reps, rpe: input.rpe })
    .eq('id', setId);
  check<null>('updateSet', result);
}

// Remove uma Série sem renumerar as restantes.
export async function deleteSet(setId: string): Promise<void> {
  const result = await supabase.from('workout_set_logs').delete().eq('id', setId);
  check<null>('deleteSet', result);
}

/**
 * Séries da Sessão Concluída mais recente que tem o exercício.
 * Devolve lista vazia quando o exercício nunca foi registrado em uma Sessão Concluída.
 */
export async function getLastCompletedSets(exerciseId: string): Promise<SetLog[]> {
  const latestResult = await supabase
    .from('workout_set_logs')
    .select('session_id, workout_sessions!inner(finished_at)')
    .eq('exercise_id', exerciseId)
    .not('workout_sessions.finished_at', 'is', null)
    .order('finished_at', { referencedTable: 'workout_sessions', ascending: false })
    .limit(1)
    .maybeSingle<{ session_id: string }>();
  const latest = check<{ session_id: string } | null>('getLastCompletedSets', latestResult);
  if (!latest) {
    return [];
  }

  const setsResult = await supabase
    .from('workout_set_logs')
    .select('*')
    .eq('session_id', latest.session_id)
    .eq('exercise_id', exerciseId)
    .order('set_number');
  return check<SetLog[]>('getLastCompletedSets', setsResult);
}
