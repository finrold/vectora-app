# Implementation Plan

## Overview

Plano de implementação da spec 02-workouts, na ordem de dependência: banco e seed, lógica de domínio com testes, repositório Supabase, UI e validação manual no Expo Go. Nenhuma tarefa deste arquivo foi executada.

As tarefas de propriedade (2.8 a 2.15) correspondem uma a uma às Correctness Properties 1 a 8 de `design.md`. Os checkpoints marcam pontos de integração que precisam de validação antes da próxima etapa.

## Tasks

- [x] 1. Preparar schema e seed no banco
  - [x] 1.1 Acrescentar a `src/db/schema.sql` o índice único parcial `workout_sessions_one_open_per_user` (sobre `user_id`, onde `finished_at is null`) e o índice único `workout_set_logs_unique_set` (sobre `session_id`, `exercise_id`, `set_number`).
    _Requirements: 3.2, 3.3_
  - [x] 1.2 Acrescentar a `src/db/schema.sql` a função `save_workout_template` com `security invoker`, seguida de `revoke execute ... from public, anon` e `grant execute ... to authenticated`.
    _Requirements: 2.4, 8.4_
  - [x] 1.3 Conferir em `src/db/schema.sql` que os GRANTs existentes para `authenticated` cobrem as tabelas usadas pela RPC, e que nenhum GRANT extra é necessário para os índices novos.
    _Requirements: 8.1, 8.4_
  - [x] 1.4 Criar `src/db/seed-exercises.sql` com exercícios comuns de força, cobrindo `muscle_group`, `movement_pattern`, `equipment` (incluindo `peso_corporal`) e `is_lower_body`, com `insert ... on conflict (name) do nothing`.
    _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.5 Checkpoint: com o usuário, aplicar o schema e o seed no Supabase de teste, rodar o seed duas vezes, conferir a contagem e confirmar o GRANT da RPC.
    _Requirements: 1.3, 8.4_

- [x] 2. Implementar e testar a lógica de domínio em `src/domain/workouts.ts`
  - [x] 2.1 Implementar `validateTemplateItem` com as faixas do design (`targetSets` de 1 a 10, `repMin` de 1 a 30, `repMax` de 1 a 50, `repMin <= repMax`, `loadStepKg` de 0,25 a 20, `restSeconds` de 0 a 600) e o tipo `ValidationResult`.
    _Requirements: 2.3_
  - [x] 2.2 Implementar `validateSetInput`: carga aceita vírgula ou ponto via `parseDecimal` de `src/domain/body-forms.ts`, faixa de 0 a 500 kg, repetições inteiras de 1 a 100, RIR opcional de 0 a 5 convertido em `rpe`.
    _Requirements: 3.4, 3.5, 3.6_
  - [x] 2.3 Implementar `rirToRpe`, `rpeToRir` e `localIsoDateFromInstant`, este último com a data no fuso do dispositivo.
    _Requirements: 3.6, 6.2_
  - [x] 2.4 Implementar `nextSetNumber`, que devolve o maior número existente mais um, ou 1 para lista vazia.
    _Requirements: 3.3_
  - [x] 2.5 Implementar `summarizeSession` com soma em centavos inteiros e arredondamento final em duas casas, retornando zeros para lista vazia.
    _Requirements: 5.1, 5.2, 5.3_
  - [x] 2.6 Implementar `suggestDoubleProgression` com as regras do design: sem histórico, carga de referência pela maior carga, séries de referência, aumento e manutenção.
    _Requirements: 4.2, 4.3, 4.4_
  - [x] 2.7 Escrever `src/domain/workouts.test.ts` com testes de exemplo em Vitest para cada função: bordas das faixas, "22,5" e "22.5" iguais, RIR 6 recusado, carga 0 aceita, carga -1 recusada, lista de séries vazia e sessão sem séries.
    _Requirements: 9.2_
  - [x] 2.8 Escrever em `src/domain/workouts.property.test.ts` a Property 1 do design (dupla progressão segue a regra da carga de referência) com fast-check, com no mínimo 100 execuções.
    _Requirements: 4.3, 4.4, 9.2_
  - [x] 2.9 Escrever em `src/domain/workouts.property.test.ts` a Property 2 do design (próximo número de série é o maior mais um) com fast-check, com no mínimo 100 execuções.
    _Requirements: 3.3, 9.2_
  - [x] 2.10 Escrever em `src/domain/workouts.property.test.ts` a Property 3 do design (vírgula e ponto dão o mesmo valor de carga) com fast-check, com no mínimo 100 execuções.
    _Requirements: 3.4, 9.2_
  - [x] 2.11 Escrever em `src/domain/workouts.property.test.ts` a Property 4 do design (validação da Série aceita exatamente os valores válidos) com fast-check, com no mínimo 100 execuções.
    _Requirements: 3.5, 3.6, 9.2_
  - [x] 2.12 Escrever em `src/domain/workouts.property.test.ts` a Property 5 do design (RIR e RPE são inversos dentro da faixa) com fast-check, com no mínimo 100 execuções.
    _Requirements: 3.6, 9.2_
  - [x] 2.13 Escrever em `src/domain/workouts.property.test.ts` a Property 6 do design (validação do Item aceita exatamente as faixas definidas) com fast-check, com no mínimo 100 execuções.
    _Requirements: 2.3, 9.2_
  - [x] 2.14 Escrever em `src/domain/workouts.property.test.ts` a Property 7 do design (resumo soma volume e conta séries) com fast-check, com no mínimo 100 execuções.
    _Requirements: 5.1, 5.2, 5.3, 9.2_
  - [x] 2.15 Escrever em `src/domain/workouts.property.test.ts` a Property 8 do design (datas ISO ida e volta em dd-mm-aaaa) com fast-check, com no mínimo 100 execuções.
    _Requirements: 6.2, 7.1, 9.2_
  - [x] 2.16 Checkpoint: rodar a suíte de `src/domain` com Vitest, confirmar que todos os testes passam e que nenhum arquivo de `src/domain/` importa React, React Native ou o cliente Supabase.
    _Requirements: 9.1, 9.2_

- [x] 3. Implementar o repositório Supabase em `src/lib/workouts.ts`
  - [x] 3.1 Criar o módulo com um helper de erro que chama `throwSupabaseError` com o rótulo `workouts.<operação>` e relança o erro, e implementar `listExercises` (somente `select`) e `listTemplates` (com os itens, filtrado pelas políticas de RLS).
    _Requirements: 1.5, 2.6, 7.4, 8.1_
  - [x] 3.2 Implementar `saveTemplate`, que chama a RPC `save_workout_template` com os itens em JSON, e `deleteTemplate`, que faz `delete`. Nenhum dos dois envia `user_id` vindo da UI.
    _Requirements: 2.1, 2.2, 2.4, 2.5, 8.2, 8.3_
  - [x] 3.3 Implementar `findOpenSession` e `startSession`, que copia `focus` do Template e grava `started_at` em ISO. Em erro 23505, `startSession` relê a Sessão em Andamento e a devolve.
    _Requirements: 3.1, 3.2, 7.2, 8.2_
  - [x] 3.4 Implementar `listSetsForSession`, `recordSet` (com `nextSetNumber` e uma nova tentativa em erro 23505), `updateSet` e `deleteSet`, sem renumerar as Séries restantes.
    _Requirements: 3.3, 3.7, 8.2_
  - [x] 3.5 Implementar `finishSession`, que grava `finished_at` em ISO, e `discardSession`, que apaga a Sessão em Andamento e deixa a cascata remover as Séries.
    _Requirements: 3.8, 3.11, 7.2_
  - [x] 3.6 Implementar `getLastCompletedSets`, que busca a Sessão Concluída mais recente com o exercício, ordenando por `finished_at` decrescente, e devolve as Séries dela.
    _Requirements: 4.1, 4.5_
  - [x] 3.7 Implementar `listHistory`, que lista as Sessões com `finished_at` preenchido, ordenadas por `started_at` decrescente, com contagem e volume calculados por `summarizeSession`.
    _Requirements: 5.1, 6.1, 6.2_
  - [x] 3.8 Checkpoint: revisar o módulo para confirmar que todo erro passa por `throwSupabaseError` com rótulo, que toda data gravada é ISO, e que `npx @expo/agent-cli typecheck` passa.
    _Requirements: 7.2, 7.4_
  - [ ]* 3.9 Escrever um teste de integração opcional contra o Supabase de teste: criar uma sessão, gravar uma série, descartar a sessão e confirmar que a série saiu em cascata.
    _Requirements: 3.11, 8.1_

- [x] 4. Implementar a UI em `src/components/workout/` e `src/app/(tabs)/workout.tsx`
  - [x] 4.1 Reescrever `src/app/(tabs)/workout.tsx` como casca com estado de visão (lista, editor, sessão, histórico), sem criar rotas novas em `(tabs)`, e exibir mensagem de erro genérica quando uma chamada falha.
    _Requirements: 7.4, 9.3, 10.2_
  - [x] 4.2 Criar `template-list.tsx` e `exercise-picker.tsx`, com o seletor agrupado por `muscle_group` e o estado vazio da lista de Templates.
    _Requirements: 1.4, 2.6_
  - [x] 4.3 Criar `template-editor.tsx` com nome, foco, Itens, validação por campo usando `validateTemplateItem`, salvar pelo repositório e excluir com confirmação.
    _Requirements: 2.1, 2.2, 2.3, 2.5, 7.1_
  - [x] 4.4 Criar `session-view.tsx` com início a partir de um Template, reabertura da Sessão em Andamento, Itens em ordem de `position` com meta e contagem, finalização (com confirmação se não houver Séries) e descarte com confirmação.
    _Requirements: 3.1, 3.2, 3.8, 3.9, 3.10, 3.11, 3.12_
  - [x] 4.5 Criar `set-form.tsx` com carga (vírgula ou ponto), repetições, RIR opcional, mensagens de erro por campo, e ações de corrigir e remover uma Série.
    _Requirements: 3.4, 3.5, 3.6, 3.7_
  - [x] 4.6 Criar `progression-hint.tsx` e a exibição do último treino, com as Séries da última Sessão Concluída, "Sem histórico" quando não houver, e a sugestão de dupla progressão com as cores de `status-colors.ts`.
    _Requirements: 4.1, 4.2, 7.3_
  - [x] 4.7 Criar `history-list.tsx` com data em dd-mm-aaaa, nome da ficha ou "Ficha removida", número de Séries, Volume e estado vazio.
    _Requirements: 6.1, 6.2, 6.3, 7.1_
  - [x] 4.8 Checkpoint: rodar `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint` e corrigir os apontamentos.
    _Requirements: 9.3_

- [ ] 5. Roteiro de validação manual no Expo Go
  - [ ] 5.1 Subir o app com `npx @expo/agent-cli dev --android` e rodar `npx @expo/agent-cli smoke --android`, conferindo a captura de tela salva.
    _Requirements: 10.1_
  - [ ] 5.2 Executar no Expo Go o fluxo completo: criar um Template com exercício de peso corporal, iniciar a sessão, registrar uma série com carga "22,5" e outra com 0 kg, conferir o último treino e a sugestão numa segunda sessão concluída, finalizar, ver o histórico em dd-mm-aaaa, descartar outra sessão e confirmar que ela não aparece no histórico, e confirmar que a navegação segue na aba Treino.
    _Requirements: 3.4, 3.11, 4.1, 6.1, 6.2, 10.2_
  - [ ] 5.3 Testar o isolamento com dois usuários de teste no SQL Editor: um usuário não lê nem altera Templates, Sessões ou Séries do outro, e a chamada RPC com a chave anônima é recusada.
    _Requirements: 1.5, 8.1, 8.3, 8.4_
  - [ ] 5.4 Medir o contraste dos pares de cor usados de `src/constants/status-colors.ts` nos temas claro e escuro, com mínimo de 4,5:1.
    _Requirements: 7.3_
  - [ ] 5.5 Checkpoint final: conferir que cada requisito tem ao menos uma tarefa, que a suíte de `src/domain` passa e que os roteiros 5.2 a 5.4 foram executados.
    _Requirements: 9.2, 10.1_

## Notes

- Os checkpoints 1.5 e 5.2 a 5.4 exigem ação do usuário, porque dependem do Supabase de teste e do Expo Go.
- A tarefa 3.9 é opcional e marcada com `*`. As demais são obrigatórias.
- O grafo de dependências considera só as tarefas folha. As tarefas com subtarefas são agrupadores.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.4"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.5"] },
    { "id": 4, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 5, "tasks": ["2.7", "2.8", "2.9", "2.10", "2.11", "2.12", "2.13", "2.14", "2.15"] },
    { "id": 6, "tasks": ["2.16"] },
    { "id": 7, "tasks": ["3.1"] },
    { "id": 8, "tasks": ["3.2", "3.3", "3.6", "3.7"] },
    { "id": 9, "tasks": ["3.4", "3.5"] },
    { "id": 10, "tasks": ["3.8", "3.9"] },
    { "id": 11, "tasks": ["4.1"] },
    { "id": 12, "tasks": ["4.2", "4.4", "4.7"] },
    { "id": 13, "tasks": ["4.3", "4.5"] },
    { "id": 14, "tasks": ["4.6"] },
    { "id": 15, "tasks": ["4.8"] },
    { "id": 16, "tasks": ["5.1", "5.3", "5.4"] },
    { "id": 17, "tasks": ["5.2"] },
    { "id": 18, "tasks": ["5.5"] }
  ]
}
```
