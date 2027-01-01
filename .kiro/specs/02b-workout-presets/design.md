# Design Document

## Overview

A feature adiciona três programas de treino prontos e um fluxo para aplicá-los pela aba Treino. A lógica fica em um módulo puro, `src/domain/workout-presets.ts`. A interface é um modal novo, aberto pelo botão "Modelos prontos" do `template-list.tsx`. A gravação usa o `saveTemplate` existente, uma chamada por ficha, sem mudança no Supabase.

Decisões principais:

- **Objetivo com os valores do app.** O perfil guarda `recomposicao`, `cutting` e `bulking` (tipo `Goal` de `src/domain/metrics.ts`). O catálogo usa esse tipo.
- **Catálogo por nome de exercício.** Os itens guardam o nome do exercício. Os ids só existem no banco, então o Preset_Resolver converte nome em id em tempo de execução, a partir de `listExercises`.
- **Programa com exercício ausente não é aplicado.** Gravar uma ficha incompleta sem o usuário perceber é pior do que bloquear e mostrar o aviso.
- **Reaplicar é seguro.** O schema não tem nome único para fichas. Por isso a aplicação pula fichas cujo nome já existe. Isso evita duplicatas e também permite repetir a aplicação depois de uma falha no meio.
- **Aplicação sequencial com callback.** `applyDrafts` recebe a função de gravação como parâmetro. A regra de parar no primeiro erro fica no domínio e é testável sem Supabase.
- **Modal nativo, sem rota.** O componente usa `Modal` do React Native dentro da aba Treino. `src/app/(tabs)/_layout.tsx`, `workout.tsx` e o schema não mudam.
- **Parâmetros por perfil de exercício.** Para o catálogo não repetir 70 linhas de números, cada item usa um de quatro perfis (pesado, composto, isolador, corporal), com ajustes pontuais.

## Architecture

```mermaid
flowchart TD
  TL[template-list.tsx<br/>botão Modelos prontos] -->|abre| PM[preset-modal.tsx]
  PM -->|listExercises| LIB[src/lib/workouts.ts]
  PM -->|fetchProfile| BR[src/lib/body-repository.ts]
  PM -->|saveTemplate por ficha| LIB
  PM -->|usa| DOM[src/domain/workout-presets.ts]
  DOM -->|tipos e validação| WK[src/domain/workouts.ts]
  DOM -->|tipo Goal| MT[src/domain/metrics.ts]
  LIB --> SB[(Supabase: exercises, RPC save_workout_template)]
  T[workout-presets.test.ts<br/>workout-presets.property.test.ts] -->|lê nomes| SEED[src/db/seed-exercises.sql]
  T --> DOM
```

Fluxo de aplicação:

```mermaid
sequenceDiagram
  participant U as Usuário
  participant PM as preset-modal
  participant D as workout-presets
  participant L as lib/workouts
  U->>PM: Modelos prontos
  PM->>L: listExercises()
  PM->>PM: fetchProfile(userId), falha vira objetivo nulo
  PM->>D: sortProgramsForGoal(programas, objetivo)
  U->>PM: Aplicar programa
  PM->>D: resolveProgram(programa, exercícios)
  PM->>D: planApplication(rascunhos, nomes existentes)
  PM->>D: applyDrafts(toSave, saveTemplate)
  D->>L: saveTemplate(ficha 1..n), para no primeiro erro
  PM->>U: fecha e lista recarrega, ou mostra erro e contagem
```

Arquivos novos e alterados:

| Arquivo | Mudança |
| --- | --- |
| `src/domain/workout-presets.ts` | novo: catálogo, resolver, ordenação, plano e aplicação |
| `src/domain/workout-presets.test.ts` | novo: testes de exemplo |
| `src/domain/workout-presets.property.test.ts` | novo: propriedades com fast-check |
| `src/components/workout/preset-modal.tsx` | novo: modal de modelos prontos |
| `src/components/workout/template-list.tsx` | alterado: botão, estado do modal e recarga |
| `src/db/schema.sql`, `src/db/seed-exercises.sql`, `src/app/(tabs)/_layout.tsx` | sem alteração |

## Components and Interfaces

### `src/domain/workout-presets.ts`

Importa somente tipos e funções de `./workouts` e `./metrics`. Sem React, UI nem Supabase.

```ts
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

export const PRESET_PROGRAMS: readonly PresetProgram[];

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

export function normalizeName(name: string): string;
export function resolveProgram(program: PresetProgram, exercises: readonly ExerciseRef[]): ResolvedProgram;
export function isRecommended(program: PresetProgram, goal: Goal | null): boolean;
export function sortProgramsForGoal(programs: readonly PresetProgram[], goal: Goal | null): PresetProgram[];
export function planApplication(drafts: readonly PresetDraft[], existingNames: readonly string[]): ApplicationPlan;
export function applyDrafts(
  drafts: readonly PresetDraft[],
  save: (draft: PresetDraft) => Promise<unknown>,
): Promise<ApplyResult>;
```

Comportamento:

- `normalizeName` devolve `name.normalize('NFC').trim()`. Vale para nomes de exercício e de ficha.
- `resolveProgram` monta um mapa `normalizeName(name) -> id` e percorre as fichas na ordem. Para cada item, com nome no mapa, cria `{ ...faixas, exerciseId, position }` com `position` igual ao índice entre os itens resolvidos. Sem o nome no mapa, cria um `PresetWarning` com a mensagem `Exercício "X" não encontrado no catálogo (ficha "Y").` e não cria o item. Nunca altera as entradas.
- `sortProgramsForGoal` com `goal` nulo devolve uma cópia na ordem original. Com objetivo, devolve os recomendados primeiro e os demais depois, cada grupo na ordem original.
- `planApplication` compara `normalizeName(draft.name)` com os nomes existentes normalizados. Mantém a ordem dos rascunhos em `toSave` e em `skipped`.
- `applyDrafts` chama `save` para cada rascunho em sequência (`await` em loop). No primeiro erro, para e devolve `{ savedCount, error }`. Sem erro, devolve `{ savedCount: drafts.length, error: null }`.

### Catálogo

Perfis de parâmetros (internos ao módulo):

| Perfil | Séries | Repetições | Incremento (kg) | Descanso (s) | Uso |
| --- | --- | --- | --- | --- | --- |
| `pesado` | 3 | 6 a 10 | 2,5 | 150 | agachamento, supino reto, stiff e remada com barra |
| `composto` | 3 | 8 a 12 | 2 | 90 | demais multiarticulares |
| `isolador` | 3 | 10 a 15 | 1 | 60 | elevação lateral, roscas, tríceps, extensora, flexora, crucifixo |
| `corporal` | 3 | 12 a 20 | 1 | 60 | peso corporal e abdômen |

Ajustes pontuais: Leg press 45, Hip thrust com barra e panturrilha em pé usam incremento 5; Barra fixa usa repetições 5 a 10; Prancha não é usada, porque a faixa de repetições não expressa tempo.

Programas e fichas (todos os nomes existem em `seed-exercises.sql`):

| Programa | Nível | Dias | Recomendado para |
| --- | --- | --- | --- |
| Full Body 3x | iniciante | 3 | `recomposicao`, `cutting` |
| Upper/Lower 4x | intermediario | 4 | `recomposicao`, `bulking` |
| Push/Pull/Legs ABC | intermediario | 3 | `bulking` |

**Full Body 3x** (ficha com `Focus` `fullbody`)

| Ficha | Exercícios |
| --- | --- |
| Full Body 3x - A | Agachamento livre com barra, Supino reto com barra, Remada curvada com barra, Desenvolvimento com halteres, Abdominal supra no solo |
| Full Body 3x - B | Leg press 45, Supino inclinado com halteres, Puxada frente na polia, Stiff com halteres, Elevação lateral com halteres, Abdominal na polia |
| Full Body 3x - C | Agachamento búlgaro com halteres, Flexão de braço, Remada sentada no cabo, Hip thrust com barra, Rosca alternada com halteres, Tríceps na polia, Elevação de panturrilha em pé |

**Upper/Lower 4x**

| Ficha | Focus | Exercícios |
| --- | --- | --- |
| Upper/Lower 4x - Superior A | superior | Supino reto com barra, Remada curvada com barra, Desenvolvimento com halteres, Puxada frente na polia, Rosca direta com barra, Tríceps na polia |
| Upper/Lower 4x - Inferior A | inferior | Agachamento livre com barra, Stiff com halteres, Leg press 45, Mesa flexora, Elevação de panturrilha em pé, Abdominal na polia |
| Upper/Lower 4x - Superior B | superior | Supino inclinado com halteres, Remada sentada no cabo, Desenvolvimento na máquina, Barra fixa, Elevação lateral com halteres, Rosca alternada com halteres |
| Upper/Lower 4x - Inferior B | inferior | Stiff com barra, Agachamento búlgaro com halteres, Hip thrust com barra, Cadeira extensora, Elevação de panturrilha em pé, Abdominal supra no solo |

**Push/Pull/Legs ABC**

| Ficha | Focus | Exercícios |
| --- | --- | --- |
| Push/Pull/Legs ABC - Push | superior | Supino reto com barra, Supino inclinado com halteres, Desenvolvimento com halteres, Elevação lateral com halteres, Tríceps na polia, Mergulho no banco |
| Push/Pull/Legs ABC - Pull | superior | Barra fixa, Remada curvada com barra, Puxada frente na polia, Remada sentada no cabo, Rosca direta com barra, Rosca alternada com halteres |
| Push/Pull/Legs ABC - Legs | inferior | Agachamento livre com barra, Leg press 45, Stiff com barra, Mesa flexora, Cadeira extensora, Elevação de panturrilha em pé, Abdominal na polia |

Cobertura dos Objetivos: `recomposicao` tem Full Body 3x e Upper/Lower 4x, `cutting` tem Full Body 3x, `bulking` tem Upper/Lower 4x e Push/Pull/Legs ABC.

### `src/components/workout/preset-modal.tsx`

```ts
type Props = {
  visible: boolean;
  existingTemplateNames: string[];
  onClose: (changed: boolean) => void; // changed: ao menos uma ficha foi gravada
};
```

- Usa `Modal` do React Native (`animationType="slide"`, `onRequestClose` ignorado durante a aplicação), `SafeAreaView` e `ScrollView`. Reutiliza `Card`, `MutedText`, `ActionButton`, `LoadError`, `StatusText` e `focusLabel` de `workout-ui.tsx`.
- Ao abrir (`visible` passa a `true`), carrega em paralelo `listExercises()` e o Objetivo: `fetchProfile(userId)` com `userId` de `useSessionStore`. A falha do perfil, ou a ausência de `userId`, resulta em objetivo nulo e não bloqueia a lista. A falha de `listExercises` mostra `LoadError` com `GENERIC_LOAD_ERROR` e "Tentar novamente".
- Calcula `sortProgramsForGoal(PRESET_PROGRAMS, goal)` e, por Programa, `resolveProgram` e `planApplication` com `existingTemplateNames`.
- Cada Programa aparece em um `Card` com nome, selo "Recomendado para você" (quando `isRecommended`), nível, frequência (`3 dias por semana`) e descrição. A prévia lista cada ficha com `focusLabel(focus)` e os nomes dos exercícios.
- Estados do botão "Aplicar programa": desabilitado com avisos exibidos quando `canApply` é falso; desabilitado com o texto "Programa já aplicado" quando `toSave` é vazio; ocupado no Programa acionado e desabilitado nos demais durante a gravação.
- Ao acionar, chama `applyDrafts(plan.toSave, saveTemplate)`. Sem erro, chama `onClose(true)`. Com erro, mostra `GENERIC_SAVE_ERROR` com "N de M fichas gravadas" e mantém o modal aberto, guardando `changed = savedCount > 0` para o `onClose` seguinte.
- Os estados vivem no componente. Os `setState` ficam em callbacks de promise, como em `template-list.tsx`.

### `src/components/workout/template-list.tsx`

- Novo botão `ActionButton` "Modelos prontos" (`tone="secondary"`) na linha de ações, junto a "Nova ficha" e "Histórico".
- Novo estado `presetsOpen`. Renderiza `<PresetModal visible={presetsOpen} existingTemplateNames={templates.map((t) => t.name)} onClose={...} />`.
- `onClose(changed)` fecha o modal e, se `changed`, chama a recarga já existente (`setStatus('loading')` e `setReloadKey`).
- O botão fica desabilitado enquanto `status` não é `ready`, para que `existingTemplateNames` esteja completo.

## Data Models

Nenhuma tabela nova nem alteração de coluna. Dados usados:

| Dado | Origem | Uso |
| --- | --- | --- |
| `exercises (id, name)` | `listExercises()` | resolver nome em `exerciseId` |
| `profiles.goal` | `fetchProfile(userId)` | ordenar e marcar recomendados |
| `workout_templates.name` | `listTemplates()` (já em memória no Template_List) | pular fichas já existentes |
| fichas novas | RPC `save_workout_template` via `saveTemplate` | gravação, `p_template_id` nulo |

`PresetDraft` é atribuível a `TemplateDraft` (`id: null`, `items` com `exerciseId` e `position` a partir de 0), que é o formato que o `template-editor.tsx` já envia ao `saveTemplate`.

## Error Handling

| Situação | Tratamento |
| --- | --- |
| `listExercises` falha | `LoadError` com `GENERIC_LOAD_ERROR` e "Tentar novamente" (requisito 4.5) |
| Perfil indisponível ou sem sessão | objetivo nulo, lista na ordem do catálogo, sem selo (requisito 3.4) |
| Exercício do programa ausente em `exercises` | aviso por exercício e ficha, botão desabilitado (requisitos 2.5, 2.6, 5.3). Causa provável: seed não aplicado no Supabase |
| `saveTemplate` falha na ficha k | para as seguintes, mostra `GENERIC_SAVE_ERROR` e a contagem de fichas gravadas, recarrega a lista ao fechar (requisitos 5.8, 5.9). Repetir a aplicação pula as fichas já gravadas |
| Nome de ficha já existe | a ficha é pulada, sem erro (requisito 5.4) |
| Todas as fichas já existem | "Programa já aplicado", botão desabilitado (requisito 5.5) |
| Fechar durante a gravação | ignorado até a gravação terminar (requisito 5.6) |

Os detalhes do erro do Supabase não aparecem na interface, como no restante da aba Treino.

## Testing Strategy

Vitest (ambiente node, `src/**/*.test.ts`) e fast-check, já instalados. Os testes não usam rede nem Supabase.

**Testes de exemplo** em `src/domain/workout-presets.test.ts`:

- Leitura de `src/db/seed-exercises.sql` com `readFileSync` e extração dos nomes pela expressão `/^\s*\('([^']+)',/gm`. O teste confere que a extração devolve 32 nomes, para falhar se o formato do arquivo mudar.
- Todo `exerciseName` do catálogo pertence ao conjunto do seed (requisitos 1.5, 6.1).
- Todo item passa em `validateTemplateItem` (requisitos 1.6, 6.2).
- Três programas, campos obrigatórios, ids únicos, nomes de ficha únicos, fichas não vazias, sem exercício repetido na mesma ficha, ao menos um recomendado por Objetivo (requisitos 1.1 a 1.4, 1.7, 6.3, 6.4).
- O arquivo do catálogo não contém imports de `react`, `react-native`, `@/lib` nem `supabase` (requisito 1.8).
- Resolver com catálogo completo (nome para id), com um exercício removido (aviso com os dois nomes e `canApply` falso) e com nome em forma NFD ou com espaços nas pontas (requisito 2.4).
- Ordenação com cada Objetivo e com `null`.
- `planApplication` com nomes existentes em caixa e espaços diferentes.
- `applyDrafts` com falha na ficha 2 de 3: duas chamadas, `savedCount` igual a 1.

**Testes de propriedade** em `src/domain/workout-presets.property.test.ts`, com fast-check, no mínimo 100 execuções cada. Cada teste leva o comentário `// Feature: 02b-workout-presets, Property N: <título>`, como nas specs anteriores.

**Interface.** O projeto não tem harness de renderização para React Native, então o modal e o botão têm verificação manual no Expo Go:

1. Abrir "Modelos prontos" com perfil em cada Objetivo e conferir ordem e selo.
2. Abrir sem rede e conferir a mensagem de erro e "Tentar novamente".
3. Aplicar Full Body 3x e conferir as 3 fichas na lista, com os exercícios certos.
4. Abrir de novo e conferir "Programa já aplicado".
5. Apagar uma ficha, aplicar de novo e conferir que só ela é recriada.
6. Iniciar uma sessão com uma ficha aplicada.

Restrições (requisitos 7.1 a 7.4) conferidas por `git diff` sobre `schema.sql`, `seed-exercises.sql`, `(tabs)/_layout.tsx` e `package.json`. Antes de concluir, rodar `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint`, conforme o `AGENTS.md`.

## Correctness Properties

*Uma propriedade é uma característica que deve valer em todas as execuções válidas do sistema. Ela liga a especificação ao teste automatizado.*

### Property 1: Resolução completa mapeia nomes em ids

*For any* Programa do catálogo e qualquer Catalogo_Exercicios que contenha todos os nomes do Programa, cada um com id distinto, `resolveProgram` devolve exatamente um rascunho por ficha, com `id` nulo, o nome e o `Focus` da ficha, itens na ordem da ficha, `exerciseId` igual ao id do exercício de mesmo nome, `position` igual ao índice (0, 1, 2, ...), as faixas do item copiadas sem mudança, nenhum aviso e `canApply` verdadeiro.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 2: Avisos correspondem exatamente aos exercícios ausentes

*For any* Programa do catálogo e qualquer subconjunto do Catalogo_Exercicios, o conjunto de avisos de `resolveProgram` é igual ao conjunto de pares (ficha, exercício) do Programa cujo nome não está no subconjunto, cada aviso cita o nome do exercício e o da ficha, e `canApply` é verdadeiro se e somente se não há avisos.

**Validates: Requirements 2.5, 2.6**

### Property 3: O resolver é puro

*For any* Programa e Catalogo_Exercicios, chamar `resolveProgram` duas vezes com as mesmas entradas devolve resultados profundamente iguais, e as entradas, congeladas com `Object.freeze` em profundidade, continuam iguais às originais.

**Validates: Requirements 2.7**

### Property 4: Ordenação por Objetivo é uma partição estável

*For any* Objetivo ou `null`, `sortProgramsForGoal(PRESET_PROGRAMS, goal)` é uma permutação do catálogo em que, com Objetivo, todo Programa recomendado para ele vem antes de todo Programa não recomendado, cada grupo mantém a ordem original do catálogo, e com `null` o resultado é o catálogo na ordem original.

**Validates: Requirements 3.1, 3.2, 3.4**

### Property 5: O plano de aplicação particiona os rascunhos pelos nomes existentes

*For any* lista de rascunhos e qualquer lista de nomes existentes (com variações de espaços e de forma Unicode), `planApplication` devolve `toSave` e `skipped` disjuntos cuja união é a lista de entrada, ambos na ordem original, com um rascunho em `skipped` se e somente se seu nome normalizado está entre os nomes existentes normalizados, e `toSave` vazio se e somente se todos os nomes já existem.

**Validates: Requirements 5.4, 5.5**

### Property 6: A aplicação é sequencial e para no primeiro erro

*For any* lista de rascunhos e qualquer ponto de falha `k` (entre 0 e o tamanho da lista, com `k` igual ao tamanho significando sem falha), `applyDrafts` com um `save` que rejeita na chamada de índice `k` chama `save` exatamente para os rascunhos de índice 0 até `min(k, n - 1)`, na ordem da lista e uma chamada por vez, devolve `savedCount` igual a `k` e `error` não nulo quando `k < n`, e devolve `savedCount` igual a `n` e `error` nulo quando não há falha.

**Validates: Requirements 5.2, 5.8**
