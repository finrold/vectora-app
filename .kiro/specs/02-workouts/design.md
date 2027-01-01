# Design Document

## Overview

O módulo de treino de força entra na aba Treino sem criar novas rotas. `src/app/(tabs)/workout.tsx` vira uma casca que alterna entre quatro visões internas (lista de Templates, editor de Template, Sessão e Histórico). Cada visão é um componente em `src/components/workout/`.

Regras de negócio puras ficam em `src/domain/workouts.ts`. Acesso ao Supabase fica em `src/lib/workouts.ts`, que é o único módulo que importa o cliente Supabase. Os componentes de UI chamam esse módulo e a Lógica de Domínio, e não falam direto com o banco.

A spec reutiliza o schema existente. As mudanças no banco são limitadas a: um índice único parcial para garantir uma Sessão em Andamento por usuário, um índice único para números de série, e uma função `save_workout_template` para salvar Template e Itens em uma operação, com EXECUTE concedido só a `authenticated`. Todas são acrescentadas a `src/db/schema.sql`.

## Key Decisions

| Tema | Decisão | Motivo e trade-off |
| --- | --- | --- |
| Catálogo | Seed em `src/db/seed-exercises.sql`, com exercícios comuns incluindo peso corporal, aplicado no SQL Editor do Supabase | A política de `exercises` só permite `select`. Um JSON exigiria um script com chave de serviço, o que fica fora do app. |
| RIR | `rpe = 10 - RIR`, com RIR de 0 a 5 | O schema tem `rpe` e não tem coluna de RIR. A conversão mantém o dado compatível com RPE. |
| Série concluída | Uma Série gravada já está concluída | O schema não tem coluna de status por série. Evita um campo que não teria uso. |
| Sessão em Andamento | Índice único parcial `workout_sessions(user_id) where finished_at is null` | Garante no banco que só existe uma sessão aberta por usuário, mesmo com dois dispositivos. |
| Número da série | Índice único `workout_set_logs(session_id, exercise_id, set_number)` | Evita duplicar séries em uma corrida entre dispositivos. Em conflito, o app relê e tenta uma vez. |
| Salvar Template | Função `save_workout_template` (security invoker) | O cliente Supabase não tem transação. A função grava Template e Itens juntos e as políticas de RLS continuam valendo. |
| Volume | Cálculo em centavos inteiros (`Math.round(weight × 100)`) e divisão final por 100 | Evita erro de ponto flutuante na soma. |
| Fuso horário | Data de exibição calculada com o fuso do dispositivo | O usuário está no Brasil e espera a data do treino no próprio fuso. |
| Offline | Online-first. Ler e gravar exige conexão com o Supabase. Sem SQLite nem fila de sincronização nesta spec | Decisão do usuário. O modo offline fica para spec futura. |
| Carga 0 kg | Carga de 0 a 500 kg aceita. 0 kg vale para peso corporal | Exercícios de peso corporal gravam `weight_kg = 0` sem tratamento especial. |
| Descartar sessão | Ação com confirmação que apaga a linha de `workout_sessions`, e as Séries saem em cascata | Sessão errada não aparece no histórico. Não há soft delete. |
| GRANT da RPC | `revoke execute` de `public` e `anon`, e `grant execute` para `authenticated` | Impede chamada anônima da função. Índices não precisam de GRANT: herdam o acesso da tabela. |
| Navegação | Visões internas no `workout.tsx`, sem novas rotas em `(tabs)` | Expo Router cria uma aba para cada arquivo dentro de `(tabs)`. Sem novas rotas, a barra de abas não muda. |
| Testes | Vitest para exemplos e fast-check para propriedades, ambos colocalizados com o código | Segue o padrão de `body-forms.test.ts` e `metrics.test.ts`. |

## Architecture

```mermaid
flowchart LR
  subgraph UI[src/app/(tabs)/workout.tsx + src/components/workout/]
    V[Visões: lista, editor, sessão, histórico]
  end
  subgraph Domain[src/domain/workouts.ts]
    D[Dupla progressão, volume, validação, datas]
  end
  subgraph Lib[src/lib/workouts.ts]
    R[Acesso ao Supabase]
  end
  SB[(Supabase: RLS por auth.uid())]
  V --> D
  V --> R
  R --> D
  R --> SB
  R -. erro .-> E[throwSupabaseError]
```

A UI valida a entrada com a Lógica de Domínio antes de chamar `src/lib/workouts.ts`. O módulo de acesso aplica as mesmas funções ao montar os dados, para que o banco nunca receba um valor que a UI rejeitaria.

## Components and Interfaces

### Lógica de Domínio (`src/domain/workouts.ts`)

Sem imports de React, React Native ou do cliente Supabase. Pode importar `parseDecimal`, `brDateToIso` e `isoToBrDate` de `src/domain/body-forms.ts`.

```ts
export type Focus = 'superior' | 'inferior' | 'fullbody';

export type TemplateItemInput = {
  targetSets: number;
  repMin: number;
  repMax: number;
  loadStepKg: number;
  restSeconds: number;
};

export type SetRecord = { setNumber: number; weightKg: number; reps: number };

export type ProgressionInput = {
  targetSets: number;
  repMin: number;
  repMax: number;
  loadStepKg: number;
};

export type ProgressionSuggestion =
  | { kind: 'no_history' }
  | { kind: 'increase'; loadKg: number; repsMin: number; repsMax: number }
  | { kind: 'maintain'; loadKg: number; repsMin: number; repsMax: number };

export type SessionSummary = { volumeKg: number; setCount: number };

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Partial<Record<string, string>> };

// Dupla progressão sobre as Séries da última Sessão Concluída com o exercício.
export function suggestDoubleProgression(
  lastSessionSets: SetRecord[],
  input: ProgressionInput,
): ProgressionSuggestion;

// Volume em kg (duas casas) e número de Séries.
export function summarizeSession(sets: SetRecord[]): SessionSummary;

// Próximo set_number do exercício na sessão.
export function nextSetNumber(existingSetNumbers: number[]): number;

// Valida a entrada de uma Série. Carga aceita vírgula ou ponto.
export function validateSetInput(input: {
  weightText: string;
  repsText: string;
  rirText: string;
}): ValidationResult<{ weightKg: number; reps: number; rpe: number | null }>;

// Valida um Item do Template com as faixas definidas na spec.
export function validateTemplateItem(input: TemplateItemInput): ValidationResult<TemplateItemInput>;

// RIR (0 a 5) para rpe (5 a 10), e o inverso.
export function rirToRpe(rir: number): number;
export function rpeToRir(rpe: number): number;

// Instante ISO do banco para AAAA-MM-DD no fuso do dispositivo.
export function localIsoDateFromInstant(instantIso: string): string;
```

Regras de `suggestDoubleProgression`:

1. Sem Séries, retorna `no_history`.
2. Carga de Referência é a maior `weightKg` das Séries.
3. Séries de Referência são as Séries com essa carga exata.
4. Se há pelo menos `targetSets` Séries de Referência e todas têm `reps >= repMax`, retorna `increase` com `loadKg = referência + loadStepKg` e faixa `repMin`–`repMax`.
5. Caso contrário, retorna `maintain` com `loadKg = referência` e a mesma faixa.

### Acesso a dados (`src/lib/workouts.ts`)

Único módulo que importa o cliente Supabase. Cada função captura o erro, chama `throwSupabaseError` com um rótulo e relança.

| Função | Operação |
| --- | --- |
| `listExercises()` | `select` em `exercises`, ordenado por `muscle_group` e `name`. |
| `listTemplates()` | `select` em `workout_templates` com os itens, ordenado por `name`. |
| `saveTemplate(template)` | Chama a RPC `save_workout_template`. |
| `deleteTemplate(id)` | `delete` em `workout_templates`. |
| `findOpenSession()` | `select` em `workout_sessions` onde `finished_at is null`. |
| `startSession(templateId)` | `insert` em `workout_sessions`. |
| `listSetsForSession(sessionId)` | `select` em `workout_set_logs` da sessão. |
| `recordSet(session, exerciseId, input)` | `insert` em `workout_set_logs`, com `set_number` vindo de `nextSetNumber`. |
| `updateSet` / `deleteSet` | `update` ou `delete` de uma Série da Sessão em Andamento. |
| `finishSession(id)` | `update` de `finished_at`. |
| `discardSession(id)` | `delete` em `workout_sessions` da Sessão em Andamento. As Séries saem em cascata. |
| `getLastCompletedSets(exerciseId)` | Busca a Sessão Concluída mais recente com o exercício e devolve as Séries dela. |
| `listHistory()` | Sessões com `finished_at` preenchido, ordenadas por `started_at` desc, com contagem e volume calculados por `summarizeSession`. |

### Componentes de UI (`src/components/workout/`)

| Arquivo | Responsabilidade |
| --- | --- |
| `template-list.tsx` | Lista de Templates e botão de nova ficha. |
| `template-editor.tsx` | Nome, foco e Itens. Chama a validação de Item antes de salvar. |
| `exercise-picker.tsx` | Lista do Catálogo agrupada por `muscle_group`. |
| `session-view.tsx` | Itens do Template, Séries registradas, botão de finalizar e botão de descartar com confirmação. |
| `set-form.tsx` | Campos de carga (vírgula ou ponto), repetições e RIR. Mostra o último treino e a sugestão do exercício. |
| `progression-hint.tsx` | Texto da sugestão com a cor de `status-colors.ts`. |
| `history-list.tsx` | Sessões concluídas com data em dd-mm-aaaa, ficha, Séries e Volume. |

## Data Models

Mapeamento entre o schema existente e os campos da UI:

| Tabela | Campos usados | Observação |
| --- | --- | --- |
| `exercises` | `id`, `name`, `muscle_group`, `movement_pattern`, `equipment`, `is_lower_body` | Somente leitura pelo app. |
| `workout_templates` | `id`, `user_id`, `name`, `focus` | `user_id` preenchido com `auth.uid()`. |
| `workout_template_items` | `template_id`, `exercise_id`, `position`, `target_sets`, `rep_min`, `rep_max`, `load_step_kg`, `rest_seconds` | Salvo pela RPC. |
| `workout_sessions` | `id`, `user_id`, `template_id`, `focus`, `started_at`, `finished_at` | `focus` copiado do Template. |
| `workout_set_logs` | `session_id`, `user_id`, `exercise_id`, `set_number`, `weight_kg`, `reps`, `rpe` | `rpe` = `10 - RIR`. `substituted_from_id` fica nulo. |

Índices e função adicionados a `src/db/schema.sql`:

```sql
create unique index if not exists workout_sessions_one_open_per_user
  on public.workout_sessions(user_id) where finished_at is null;

create unique index if not exists workout_set_logs_unique_set
  on public.workout_set_logs(session_id, exercise_id, set_number);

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
```

Os índices novos não recebem GRANT: herdam o acesso da tabela, que o schema já concede a `authenticated`. Não há tabela nova, então `ALTER DEFAULT PRIVILEGES` não precisa de alteração.

Com `security invoker`, as políticas de RLS de `workout_templates` e `workout_template_items` continuam valendo. Um `id` de Template de outro usuário faz o `insert ... on conflict` falhar por RLS.

Faixas de validação (mesmas da spec de requisitos):

| Campo | Faixa |
| --- | --- |
| `target_sets` | 1 a 10 |
| `rep_min` | 1 a 30 |
| `rep_max` | 1 a 50, e `rep_min <= rep_max` |
| `load_step_kg` | 0,25 a 20 |
| `rest_seconds` | 0 a 600 |
| Carga da Série | 0 a 500 kg, aceita vírgula ou ponto. 0 kg vale para peso corporal |
| Repetições da Série | inteiro de 1 a 100 |
| RIR | inteiro de 0 a 5 |

## Error Handling

| Situação | Tratamento |
| --- | --- |
| Entrada inválida na UI | `validateSetInput` ou `validateTemplateItem` retorna erros por campo. Nenhuma chamada ao banco. |
| Erro do Supabase | `throwSupabaseError('workouts.<operação>', error)` em `src/lib/workouts.ts`. A UI mostra "Não foi possível salvar. Tente de novo." sem detalhes técnicos. |
| Violação de `workout_sessions_one_open_per_user` (23505) | `startSession` relê `findOpenSession` e abre a Sessão existente (requisito 3.2). |
| Violação de `workout_set_logs_unique_set` (23505) | `recordSet` relê as séries da sessão, recalcula `set_number` e tenta uma vez. Uma segunda falha vira erro comum. |
| RLS nega a operação (42501 ou zero linhas afetadas) | Tratado como erro comum. Não há fallback para outra conta. |
| Sem conexão | Erro comum. Não há fila offline nesta spec (ver Questões em Aberto). |
| Sessão sem Séries ao finalizar | Confirmação na UI (requisito 3.9), sem erro. |
| Histórico sem dados | Estado vazio (requisito 6.3), sem erro. |
| Sugestão sem histórico | `no_history`. A UI mostra "Sem histórico" e não mostra sugestão. |

## Testing Strategy

A lógica de domínio é a parte que precisa de cobertura forte. A UI e o banco são validados de forma mais direta.

**Testes unitários com Vitest (`src/domain/workouts.test.ts`)**

- `suggestDoubleProgression`: sem histórico; Séries abaixo de `targetSets`; uma Série abaixo de `repMax`; todas no topo; carga de referência escolhida pela maior carga; Séries em cargas mais leves ignoradas.
- `summarizeSession`: lista vazia retorna zeros; uma Série com carga decimal (ex.: 22,5 × 10).
- `validateSetInput`: "22,5" e "22.5" são aceitos; texto vazio, "abc" e "-1" são recusados; RIR 6 é recusado. Carga 0 é aceita e carga -1 é recusada.
- `validateTemplateItem`: um caso para cada limite de faixa da tabela acima.
- `localIsoDateFromInstant`: instante perto da meia-noite em um fuso fixo, usando o fuso do ambiente de teste.

**Testes de propriedade com fast-check (`src/domain/workouts.property.test.ts`)**

- Cada propriedade roda com no mínimo 100 execuções.
- Cada propriedade tem um comentário com o número do requisito que valida.
- Veja a seção de Correctness Properties.

**Dependências de teste**

- Vitest já é usado no repositório. Confirmar no `package.json` antes de implementar.
- fast-check precisa ser adicionado como devDependency. Seguir as regras de `AGENTS.md` para instalar pacotes Expo. Se o pacote não for Expo, confirmar a forma de instalação com o usuário.

**Verificação de integração (manual, fora da suíte unitária)**

- RLS: com dois usuários de teste, confirmar que um não lê nem grava Templates, Sessões ou Séries do outro. Executar pelo SQL Editor com `set local role authenticated` e `request.jwt.claims`.
- Índices e RPC: confirmar que uma segunda Sessão aberta falha e que `save_workout_template` não deixa Itens parciais quando uma linha falha.
- GRANT: com a chave anônima, a chamada RPC `save_workout_template` é recusada.
- Seed: rodar `src/db/seed-exercises.sql` duas vezes e confirmar a mesma contagem.

**Verificação na UI**

- Fluxo completo no Expo Go em dispositivo Android: criar Template, iniciar Sessão, registrar Séries com carga "22,5", finalizar ver o Histórico, descartar outra sessão e confirmar que ela não aparece no histórico.
- Contraste dos estados de `status-colors.ts` nos temas claro e escuro, medido com uma ferramenta de contraste (requisito 7.3).
- Gate do `AGENTS.md`: `npx @expo/agent-cli smoke --android` antes de encerrar a implementação.

## Correctness Properties

Cada propriedade abaixo roda com fast-check em no mínimo 100 execuções. Os geradores incluem casos de borda (listas vazias, valores nos limites das faixas e valores logo fora delas).

### Property 1: Dupla progressão segue a regra da carga de referência

Para toda lista não vazia de Séries e toda configuração válida (`targetSets` de 1 a 10, `repMin <= repMax`, `loadStepKg > 0`), seja `ref` a maior carga da lista e `R` o conjunto de Séries com carga igual a `ref`. Então `suggestDoubleProgression` retorna `increase` com `loadKg = ref + loadStepKg` e `repsMin = repMin` quando `|R| >= targetSets` e toda Série de `R` tem `reps >= repMax`. Nos demais casos, retorna `maintain` com `loadKg = ref`.

**Validates: Requirements 4.3, 4.4**

### Property 2: Próximo número de série é o maior mais um

Para toda lista de inteiros positivos `existingSetNumbers` (vazia ou não), `nextSetNumber(existingSetNumbers)` é igual a `max(existingSetNumbers, 0) + 1`.

**Validates: Requirements 3.3**

### Property 3: Vírgula e ponto decimal dão o mesmo valor de carga

Para todo número `n` entre 0 e 500 com até duas casas decimais, `validateSetInput` aplicado ao texto de `n` com vírgula e ao texto de `n` com ponto retorna o mesmo `weightKg`, igual a `n`.

**Validates: Requirements 3.4**

### Property 4: Validação da Série aceita exatamente os valores válidos

Para todo par de textos gerados `(weightText, repsText)` e todo `rirText` vazio ou numérico, `validateSetInput` retorna `ok` se e somente se: a carga é numérica com valor de 0 a 500 kg, as repetições são inteiro de 1 a 100, e o RIR, quando informado, é inteiro de 0 a 5.

**Validates: Requirements 3.5, 3.6**

### Property 5: RIR e RPE são inversos dentro da faixa

Para todo inteiro `rir` de 0 a 5, `rirToRpe(rir)` está entre 5 e 10 e `rpeToRir(rirToRpe(rir))` é igual a `rir`.

**Validates: Requirements 3.6**

### Property 6: Validação do Item aceita exatamente as faixas definidas

Para todo `TemplateItemInput` gerado, `validateTemplateItem` retorna `ok` se e somente se: `targetSets` é inteiro de 1 a 10, `repMin` é inteiro de 1 a 30, `repMax` é inteiro de 1 a 50, `repMin <= repMax`, `loadStepKg` está entre 0,25 e 20, e `restSeconds` é inteiro de 0 a 600.

**Validates: Requirements 2.3**

### Property 7: Resumo de sessão soma volume e conta séries

Para toda lista de Séries com carga de até duas casas entre 0 e 500 kg e repetições de 1 a 100, `summarizeSession` retorna `setCount` igual ao tamanho da lista e `volumeKg` igual à soma de `round(weightKg × 100) × reps`, dividida por 100. Para a lista vazia, o resultado é `volumeKg = 0` e `setCount = 0`.

**Validates: Requirements 5.1, 5.2, 5.3**

### Property 8: Datas ISO ida e volta em dd-mm-aaaa

Para toda data ISO `d` com calendário real, entre os anos de 1900 e 2100, `isoToBrDate(d)` tem o formato `dd-mm-aaaa` e `brDateToIso(isoToBrDate(d))` é igual a `d`.

**Validates: Requirements 6.2, 7.1**

## Decisões Fechadas

1. **Offline fora desta spec.** O módulo segue online-first. Não há SQLite nem fila de sincronização na 02-workouts. O modo offline fica para spec futura.
2. **Peso corporal.** A validação de Série aceita carga maior ou igual a 0 kg, com teto de 500 kg. Repetições continuam de 1 a 100.
3. **Descartar sessão aberta.** A visão de sessão tem a ação "Descartar sessão", com confirmação. Ela apaga a linha de `workout_sessions` e as Séries saem em cascata. A sessão não aparece no histórico.
4. **Banco.** `save_workout_template` recebe `GRANT EXECUTE` para `authenticated` e perde o acesso de `public` e `anon`. Os índices novos herdam o acesso da tabela. O seed `src/db/seed-exercises.sql` inclui exercícios comuns, com exercícios de peso corporal.
