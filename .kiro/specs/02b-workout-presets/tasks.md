# Implementation Plan

## Overview

Plano de implementação da spec 02b-workout-presets, na ordem de dependência: domínio puro, testes, interface e validação final. Nenhuma tarefa deste arquivo foi executada, e esta spec não altera `src/db/schema.sql`, `src/db/seed-exercises.sql` nem `src/app/(tabs)/_layout.tsx`.

As tarefas 2.3 a 2.8 correspondem uma a uma às Correctness Properties 1 a 6 de `design.md`.

## Tasks

- [x] 1. Implementar o domínio em `src/domain/workout-presets.ts`
  - [x] 1.1 Criar o arquivo com os tipos (`PresetLevel`, `PresetItem`, `PresetTemplate`, `PresetProgram`, `ExerciseRef`, `PresetDraft`, `PresetWarning`, `ResolvedProgram`, `ApplicationPlan`, `ApplyResult`), os quatro perfis de parâmetros (`pesado`, `composto`, `isolador`, `corporal`) e `PRESET_PROGRAMS` com Full Body 3x, Upper/Lower 4x e Push/Pull/Legs ABC, exatamente como no design. Importar só de `./workouts` e `./metrics`.
    _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_
  - [x] 1.2 Implementar `normalizeName` (NFC e `trim`) e `resolveProgram`: rascunhos com `id` nulo, `exerciseId` por nome, `position` a partir de 0, aviso com nome do exercício e da ficha para cada ausente, `canApply` igual a "sem avisos", sem alterar as entradas.
    _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x] 1.3 Implementar `isRecommended` e `sortProgramsForGoal`: recomendados primeiro, ordem original em cada grupo, cópia do catálogo na ordem original com objetivo `null`.
    _Requirements: 3.1, 3.2, 3.4_
  - [x] 1.4 Implementar `planApplication` (partição de `toSave` e `skipped` por nome normalizado, ordem preservada) e `applyDrafts` (chamadas sequenciais a `save`, para no primeiro erro, devolve `savedCount` e `error`).
    _Requirements: 5.2, 5.4, 5.5, 5.8_

- [x] 2. Testes do domínio
  - [x] 2.1 Criar `src/domain/workout-presets.test.ts` com os testes do catálogo: ler `src/db/seed-exercises.sql` com `readFileSync`, extrair os nomes com `/^\s*\('([^']+)',/gm` e conferir que são 32; todo `exerciseName` do catálogo existe no seed; todo item passa em `validateTemplateItem`; três programas com campos obrigatórios, ids e nomes de ficha únicos, fichas e itens não vazios, sem exercício repetido na mesma ficha, ao menos um recomendado por Objetivo; o arquivo do catálogo não importa `react`, `react-native`, `@/lib` nem `supabase`.
    _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 6.1, 6.2, 6.3, 6.4, 6.7_
  - [x] 2.2 Acrescentar a `src/domain/workout-presets.test.ts` os testes de exemplo: resolver com catálogo completo e com um exercício removido (aviso e `canApply` falso), nome em forma NFD e com espaços nas pontas, ordenação com cada Objetivo e com `null`, `planApplication` com nomes existentes de caixa e espaços diferentes, `applyDrafts` com falha na ficha 2 de 3.
    _Requirements: 2.4, 2.5, 2.6, 3.1, 3.2, 3.4, 5.2, 5.4, 5.8, 6.5, 6.6_
  - [x] 2.3 Criar `src/domain/workout-presets.property.test.ts` com a Property 1 do design (resolução completa mapeia nomes em ids), com fast-check e no mínimo 100 execuções.
    _Requirements: 2.1, 2.2, 2.3_
  - [x] 2.4 Escrever em `src/domain/workout-presets.property.test.ts` a Property 2 (avisos correspondem exatamente aos exercícios ausentes), gerando subconjuntos do catálogo de exercícios.
    _Requirements: 2.5, 2.6_
  - [x] 2.5 Escrever em `src/domain/workout-presets.property.test.ts` a Property 3 (o resolver é puro), com entradas congeladas em profundidade.
    _Requirements: 2.7_
  - [x] 2.6 Escrever em `src/domain/workout-presets.property.test.ts` a Property 4 (ordenação por Objetivo é uma partição estável), incluindo `null`.
    _Requirements: 3.1, 3.2, 3.4_
  - [x] 2.7 Escrever em `src/domain/workout-presets.property.test.ts` a Property 5 (o plano de aplicação particiona os rascunhos pelos nomes existentes), com variações de espaços e de forma Unicode nos nomes.
    _Requirements: 5.4, 5.5_
  - [x] 2.8 Escrever em `src/domain/workout-presets.property.test.ts` a Property 6 (a aplicação é sequencial e para no primeiro erro), com `save` falso e ponto de falha gerado.
    _Requirements: 5.2, 5.8_
  - [x] 2.9 Checkpoint: rodar `npm test` e confirmar que a suíte inteira passa, incluindo as specs anteriores.
    _Requirements: 6.7_

- [x] 3. Implementar a interface
  - [x] 3.1 Criar `src/components/workout/preset-modal.tsx` com `Modal` do React Native, conforme o design: carga de `listExercises` e do Objetivo via `fetchProfile` (falha do perfil vira `null`), `LoadError` na falha de `listExercises`, cards ordenados por `sortProgramsForGoal` com selo "Recomendado para você", nível, frequência e prévia das fichas, botão "Aplicar programa" com os estados desabilitado, "Programa já aplicado" e ocupado, avisos do resolver, aplicação por `applyDrafts` com `saveTemplate`, mensagem de erro com a contagem de fichas gravadas, fechamento bloqueado durante a gravação e `onClose(changed)`.
    _Requirements: 3.3, 3.4, 4.3, 4.4, 4.5, 4.6, 4.7, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.10_
  - [x] 3.2 Alterar `src/components/workout/template-list.tsx`: botão "Modelos prontos" (`tone="secondary"`, desabilitado fora do estado `ready`) ao lado de "Nova ficha" e "Histórico", estado `presetsOpen`, `PresetModal` com `existingTemplateNames` e recarga da lista quando `onClose(true)`.
    _Requirements: 4.1, 4.2, 4.8, 5.7, 5.9_
  - [x] 3.3 Rodar `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint` e corrigir os apontamentos.
    _Requirements: 7.4_

- [ ] 4. Validação final
  - [x] 4.1 Conferir por `git diff` que `src/db/schema.sql`, `src/db/seed-exercises.sql`, `src/app/(tabs)/_layout.tsx` e `package.json` não mudaram, e que nenhuma rota nova foi criada.
    _Requirements: 4.8, 5.10, 7.1, 7.2, 7.3, 7.4_
  - [ ] 4.2 Checkpoint com o usuário, no Expo Go: abrir "Modelos prontos" com perfil em cada Objetivo e conferir ordem e selo; abrir sem rede e conferir a mensagem com "Tentar novamente"; aplicar Full Body 3x e conferir as 3 fichas com os exercícios certos; abrir de novo e conferir "Programa já aplicado"; apagar uma ficha, aplicar de novo e conferir que só ela é recriada; iniciar uma sessão com uma ficha aplicada.
    _Requirements: 3.3, 3.4, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 5.1, 5.3, 5.5, 5.6, 5.7, 5.9_

## Notes

- A tarefa 4.2 exige ação do usuário, porque depende do Supabase com o seed aplicado e do Expo Go.
- As tarefas 1.2 a 1.4 editam o mesmo arquivo, assim como as tarefas 2.1 a 2.8. Executar em sequência, mesmo dentro de uma onda.
- O grafo de dependências considera só as tarefas folha. As tarefas com subtarefas são agrupadores.
- Objetivos no app são `recomposicao`, `cutting` e `bulking`, os valores do tipo `Goal` de `src/domain/metrics.ts`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8"] },
    { "id": 3, "tasks": ["2.9"] },
    { "id": 4, "tasks": ["3.1"] },
    { "id": 5, "tasks": ["3.2"] },
    { "id": 6, "tasks": ["3.3"] },
    { "id": 7, "tasks": ["4.1"] },
    { "id": 8, "tasks": ["4.2"] }
  ]
}
```
