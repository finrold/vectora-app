// Acesso ao Supabase para perfil e medições. Erros são lançados para a tela tratar.
// A RLS isola os dados por usuário; os filtros por user_id/id são redundância explícita.

import type { MeasurementPayload, ProfilePayload } from '@/domain/body-forms';

import { supabase } from './supabase';
import { throwSupabaseError } from './supabase-error';

export type ProfileRow = ProfilePayload & { id: string; created_at: string };

export type BodyMeasurementRow = MeasurementPayload & {
  id: string;
  user_id: string;
  created_at: string;
};

export async function fetchProfile(userId: string): Promise<ProfilePayload | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle<ProfileRow>();

  if (error) {
    throwSupabaseError('profiles.select', error);
  }
  if (!data) {
    return null;
  }
  return {
    display_name: data.display_name,
    sex: data.sex,
    birth_date: data.birth_date,
    height_cm: data.height_cm,
    goal: data.goal,
    daily_kcal_target: data.daily_kcal_target,
    daily_protein_target_g: data.daily_protein_target_g,
  };
}

export async function upsertProfile(userId: string, payload: ProfilePayload): Promise<void> {
  const { error } = await supabase.from('profiles').upsert({ id: userId, ...payload });
  if (error) {
    throwSupabaseError('profiles.upsert', error);
  }
}

// Ordenado por data da medição e, em empate, pela ordem de criação (mais recente primeiro).
export async function fetchMeasurements(userId: string): Promise<BodyMeasurementRow[]> {
  const { data, error } = await supabase
    .from('body_measurements')
    .select('*')
    .eq('user_id', userId)
    .order('measured_at', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throwSupabaseError('body_measurements.select', error);
  }
  return (data ?? []) as BodyMeasurementRow[];
}

export async function insertMeasurement(userId: string, payload: MeasurementPayload): Promise<void> {
  const { error } = await supabase.from('body_measurements').insert({ ...payload, user_id: userId });
  if (error) {
    throwSupabaseError('body_measurements.insert', error);
  }
}
