-- Seed do catálogo de exercícios (spec 02-workouts, requisitos 1.1 a 1.3)
-- Aplicar no SQL Editor do Supabase. Pode rodar mais de uma vez:
-- o conflito em `name` não cria duplicatas.
--
-- Vocabulário usado:
--   muscle_group:     peito, costas, ombro, biceps, triceps, quadriceps,
--                     posterior, gluteo, panturrilha, abdomen
--   equipment:        barra, halter, maquina, cabo, peso_corporal
--   is_lower_body:    true para quadril, coxa, panturrilha e glúteo

insert into public.exercises (name, muscle_group, movement_pattern, equipment, is_lower_body) values
  -- Peito
  ('Supino reto com barra',              'peito',      'empurrar_horizontal', 'barra',         false),
  ('Supino inclinado com halteres',      'peito',      'empurrar_inclinado',  'halter',        false),
  ('Crucifixo na máquina',               'peito',      'abrir_horizontal',    'maquina',       false),
  ('Flexão de braço',                    'peito',      'empurrar_horizontal', 'peso_corporal', false),
  -- Costas
  ('Puxada frente na polia',             'costas',     'puxar_vertical',      'cabo',          false),
  ('Barra fixa',                         'costas',     'puxar_vertical',      'peso_corporal', false),
  ('Remada curvada com barra',           'costas',     'puxar_horizontal',    'barra',         false),
  ('Remada sentada no cabo',             'costas',     'puxar_horizontal',    'cabo',          false),
  ('Remada serrote com halter',          'costas',     'puxar_horizontal',    'halter',        false),
  -- Ombro
  ('Desenvolvimento com halteres',       'ombro',      'empurrar_vertical',   'halter',        false),
  ('Desenvolvimento na máquina',         'ombro',      'empurrar_vertical',   'maquina',       false),
  ('Elevação lateral com halteres',      'ombro',      'abduzir',             'halter',        false),
  -- Bíceps
  ('Rosca direta com barra',             'biceps',     'dobrar_cotovelo',     'barra',         false),
  ('Rosca alternada com halteres',       'biceps',     'dobrar_cotovelo',     'halter',        false),
  -- Tríceps
  ('Tríceps na polia',                   'triceps',    'estender_cotovelo',   'cabo',          false),
  ('Mergulho no banco',                  'triceps',    'estender_cotovelo',   'peso_corporal', false),
  -- Quadríceps
  ('Agachamento livre com barra',        'quadriceps', 'agachar',             'barra',         true),
  ('Agachamento livre sem carga',        'quadriceps', 'agachar',             'peso_corporal', true),
  ('Leg press 45',                       'quadriceps', 'agachar',             'maquina',       true),
  ('Cadeira extensora',                  'quadriceps', 'estender_joelho',     'maquina',       true),
  ('Agachamento búlgaro com halteres',   'quadriceps', 'agachar_unilateral',  'halter',        true),
  ('Afundo com peso corporal',           'quadriceps', 'agachar_unilateral',  'peso_corporal', true),
  -- Posterior
  ('Stiff com barra',                    'posterior',  'dobrar_quadril',      'barra',         true),
  ('Stiff com halteres',                 'posterior',  'dobrar_quadril',      'halter',        true),
  ('Mesa flexora',                       'posterior',  'flexionar_joelho',    'maquina',       true),
  -- Glúteo
  ('Hip thrust com barra',               'gluteo',     'dobrar_quadril',      'barra',         true),
  ('Elevação pélvica',                   'gluteo',     'dobrar_quadril',      'peso_corporal', true),
  -- Panturrilha
  ('Elevação de panturrilha em pé',      'panturrilha', 'elevar_calcanhar',   'maquina',       true),
  ('Elevação de panturrilha sem carga',  'panturrilha', 'elevar_calcanhar',   'peso_corporal', true),
  -- Abdômen
  ('Prancha',                            'abdomen',    'core_estabilizacao',  'peso_corporal', false),
  ('Abdominal supra no solo',            'abdomen',    'flexionar_tronco',    'peso_corporal', false),
  ('Abdominal na polia',                 'abdomen',    'flexionar_tronco',    'cabo',          false)
on conflict (name) do nothing;
