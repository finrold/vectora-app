-- Perfil fixo (1 por usuário)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  sex text check (sex in ('M', 'F')),
  birth_date date,
  height_cm numeric(5,2),
  goal text not null default 'recomposicao' check (goal in ('recomposicao', 'cutting', 'bulking')),
  daily_kcal_target int,
  daily_protein_target_g int,
  created_at timestamptz not null default now()
);

-- Peso, cintura e bioimpedância
create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  measured_at date not null default current_date,
  weight_kg numeric(5,2) not null,
  waist_cm numeric(5,2),
  body_fat_pct numeric(5,2),
  lean_mass_kg numeric(5,2),
  visceral_fat numeric(4,1),
  bmr_kcal int,
  source text not null default 'balanca' check (source in ('balanca', 'bioimpedancia')),
  notes text,
  created_at timestamptz not null default now()
);

-- Catálogo de exercícios (compartilhado para todos os usuários)
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  muscle_group text not null,       -- ex.: 'peito', 'costas', 'quadriceps', 'posterior', 'gluteo', 'ombro', 'biceps', 'triceps', 'abdomen', 'panturrilha'
  movement_pattern text not null,   -- ex.: 'empurrar_horizontal', 'puxar_vertical', 'agachar', 'dobrar_quadril'
  equipment text not null,          -- ex.: 'barra', 'halter', 'maquina', 'cabo', 'peso_corporal'
  is_lower_body boolean not null default false
);

-- Fichas de treino por usuário
create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,               -- ex.: 'Superior A', 'Inferior B'
  focus text not null check (focus in ('superior', 'inferior', 'fullbody')),
  created_at timestamptz not null default now()
);

create table if not exists public.workout_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  position int not null default 0,
  target_sets int not null default 3,
  rep_min int not null default 8,
  rep_max int not null default 12,
  load_step_kg numeric(4,2) not null default 2.0,
  rest_seconds int not null default 90
);

-- Sessões e logs de força
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.workout_templates(id) on delete set null,
  focus text not null check (focus in ('superior', 'inferior', 'fullbody')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  notes text
);

create table if not exists public.workout_set_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  substituted_from_id uuid references public.exercises(id),
  set_number int not null,
  weight_kg numeric(6,2) not null,
  reps int not null,
  rpe numeric(3,1),
  created_at timestamptz not null default now()
);

-- Corridas
create table if not exists public.running_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ran_at timestamptz not null default now(),
  run_type text not null check (run_type in ('leve', 'tiro', 'tempo', 'longao')),
  distance_km numeric(6,2) not null,
  duration_seconds int not null,
  avg_hr int,
  rpe numeric(3,1),
  estimated_kcal int,
  notes text
);

-- Alimentos e refeições
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade, -- null = catálogo global
  name text not null,
  serving_label text not null default '100g',
  kcal_per_serving numeric(7,2) not null,
  protein_g numeric(6,2) not null default 0,
  carbs_g numeric(6,2) not null default 0,
  fat_g numeric(6,2) not null default 0
);

create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_date date not null default current_date,
  meal_slot text not null check (meal_slot in ('cafe', 'almoco', 'lanche', 'jantar', 'outro')),
  food_id uuid references public.foods(id) on delete set null,
  custom_name text not null,
  servings numeric(5,2) not null default 1,
  kcal numeric(7,2) not null,
  protein_g numeric(6,2) not null default 0,
  carbs_g numeric(6,2) not null default 0,
  fat_g numeric(6,2) not null default 0,
  created_at timestamptz not null default now()
);

-- Row Level Security (isolamento entre usuários)
alter table public.profiles enable row level security;
alter table public.body_measurements enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_templates enable row level security;
alter table public.workout_template_items enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_set_logs enable row level security;
alter table public.running_logs enable row level security;
alter table public.foods enable row level security;
alter table public.meal_logs enable row level security;

create policy "profiles_self" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "body_self" on public.body_measurements for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exercises_read_all" on public.exercises for select using (auth.role() = 'authenticated');
create policy "templates_self" on public.workout_templates for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "template_items_self" on public.workout_template_items for all
  using (exists (select 1 from public.workout_templates t where t.id = template_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.workout_templates t where t.id = template_id and t.user_id = auth.uid()));
create policy "sessions_self" on public.workout_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "set_logs_self" on public.workout_set_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "running_self" on public.running_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "foods_read" on public.foods for select using (owner_id is null or owner_id = auth.uid());
create policy "foods_write_self" on public.foods for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "meals_self" on public.meal_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- Módulo de treino (spec 02-workouts)
-- Uma Sessão em Andamento por usuário
create unique index if not exists workout_sessions_one_open_per_user
  on public.workout_sessions(user_id) where finished_at is null;

-- Número de série único dentro de uma sessão e exercício
create unique index if not exists workout_set_logs_unique_set
  on public.workout_set_logs(session_id, exercise_id, set_number);

-- Salva Template e Itens em uma operação. security invoker mantém a RLS ativa.
create or replace function public.save_workout_template(
  p_template_id uuid,
  p_name text,
  p_focus text,
  p_items jsonb
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_id uuid := coalesce(p_template_id, gen_random_uuid());
begin
  insert into public.workout_templates (id, user_id, name, focus)
  values (v_id, auth.uid(), p_name, p_focus)
  on conflict (id) do update set name = excluded.name, focus = excluded.focus;

  delete from public.workout_template_items where template_id = v_id;

  insert into public.workout_template_items
    (template_id, exercise_id, position, target_sets, rep_min, rep_max, load_step_kg, rest_seconds)
  select v_id, (i->>'exercise_id')::uuid, (i->>'position')::int, (i->>'target_sets')::int,
         (i->>'rep_min')::int, (i->>'rep_max')::int, (i->>'load_step_kg')::numeric,
         (i->>'rest_seconds')::int
  from jsonb_array_elements(p_items) as i;

  return v_id;
end;
$$;

revoke execute on function public.save_workout_template(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_workout_template(uuid, text, text, jsonb) to authenticated;
