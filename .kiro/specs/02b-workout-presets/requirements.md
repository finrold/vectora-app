# Requirements Document

## Introduction

Extensão da spec 02-workouts. Hoje o usuário cria cada ficha de treino manualmente na aba Treino. Esta spec adiciona programas de treino pré-prontos (Full Body 3x, Upper/Lower 4x e Push/Pull/Legs ABC), associados ao objetivo do perfil, que o usuário aplica de uma vez para gerar todas as fichas do programa.

Os programas usam somente os 32 exercícios já existentes em `src/db/seed-exercises.sql`. Nenhuma tabela, função ou política do Supabase é alterada, e as fichas são gravadas pelo `saveTemplate` que já existe em `src/lib/workouts.ts`.

O perfil guarda o objetivo como `recomposicao`, `cutting` ou `bulking` (tipo `Goal` em `src/domain/metrics.ts`). Esta spec usa esses valores, não os nomes em inglês.

## Glossary

- **Preset_Catalog**: módulo puro `src/domain/workout-presets.ts` com a lista de Programas e as funções de consulta. Não importa React, UI nem Supabase.
- **Programa**: conjunto nomeado de Fichas Modelo, com Objetivos Recomendados, nível e frequência semanal.
- **Ficha_Modelo**: uma ficha dentro de um Programa, com nome, `Focus` (`superior`, `inferior` ou `fullbody`) e lista ordenada de Itens Modelo.
- **Item_Modelo**: exercício de uma Ficha Modelo, identificado pelo nome, com séries, faixa de repetições, incremento de carga e descanso.
- **Objetivo**: valor `Goal` do perfil do usuário (`recomposicao`, `cutting` ou `bulking`).
- **Seed_File**: arquivo `src/db/seed-exercises.sql`, fonte dos 32 nomes de exercícios permitidos.
- **Catalogo_Exercicios**: linhas da tabela `exercises` devolvidas por `listExercises`, com `id` e `name`.
- **Preset_Resolver**: função pura do Preset_Catalog que converte um Programa em rascunhos de ficha com `exerciseId`, a partir do Catalogo_Exercicios.
- **Rascunho_Ficha**: objeto com a forma de `TemplateDraft` de `src/lib/workouts.ts`, com `id` nulo.
- **Template_List**: componente `src/components/workout/template-list.tsx`, a lista de fichas da aba Treino.
- **Presets_Modal**: modal aberto a partir do Template_List que lista os Programas.
- **Save_Template**: função `saveTemplate` de `src/lib/workouts.ts`.
- **Validador_Item**: função `validateTemplateItem` de `src/domain/workouts.ts`.

## Requirements

### Requirement 1: Catálogo de programas prontos

**User Story:** Como usuário, quero programas de treino prontos por objetivo, nível e frequência, para não montar cada ficha manualmente.

#### Acceptance Criteria

1. THE Preset_Catalog SHALL expor uma lista imutável com os Programas Full Body 3x, Upper/Lower 4x e Push/Pull/Legs ABC.
2. THE Preset_Catalog SHALL definir para cada Programa um identificador único, nome, nível, frequência semanal em dias e lista não vazia de Objetivos Recomendados.
3. THE Preset_Catalog SHALL definir para cada Ficha_Modelo um nome, um `Focus` e uma lista não vazia de Itens Modelo.
4. THE Preset_Catalog SHALL usar nomes de Ficha_Modelo distintos entre todos os Programas.
5. THE Preset_Catalog SHALL referenciar cada exercício pelo nome exato registrado no Seed_File.
6. THE Preset_Catalog SHALL definir em cada Item_Modelo valores que o Validador_Item aceita.
7. THE Preset_Catalog SHALL definir ao menos um Programa recomendado para cada Objetivo.
8. THE Preset_Catalog SHALL permanecer sem imports de React, de React Native, de UI e de Supabase.

### Requirement 2: Resolução de exercícios para ids

**User Story:** Como usuário, quero que os exercícios do programa sejam ligados ao catálogo do app, para que as fichas criadas funcionem na sessão de treino.

#### Acceptance Criteria

1. WHEN o Preset_Resolver recebe um Programa e o Catalogo_Exercicios, THE Preset_Resolver SHALL devolver um Rascunho_Ficha por Ficha_Modelo, com `id` nulo, o nome, o `Focus` e os Itens na ordem da Ficha_Modelo.
2. THE Preset_Resolver SHALL preencher `exerciseId` de cada item com o `id` do exercício de mesmo nome no Catalogo_Exercicios.
3. THE Preset_Resolver SHALL numerar `position` dos itens de cada Rascunho_Ficha a partir de 0, em sequência.
4. THE Preset_Resolver SHALL comparar nomes de exercício ignorando espaços nas pontas e diferenças de normalização Unicode.
5. IF um nome de exercício do Programa não existe no Catalogo_Exercicios, THEN THE Preset_Resolver SHALL registrar um aviso com o nome do exercício e o nome da Ficha_Modelo.
6. IF o Preset_Resolver registra ao menos um aviso, THEN THE Preset_Resolver SHALL sinalizar que o Programa não pode ser aplicado.
7. THE Preset_Resolver SHALL devolver o mesmo resultado para as mesmas entradas, sem alterar o Programa nem o Catalogo_Exercicios.

### Requirement 3: Recomendação por objetivo

**User Story:** Como usuário, quero ver primeiro os programas indicados para o meu objetivo, para escolher mais rápido.

#### Acceptance Criteria

1. WHEN o Objetivo do perfil é conhecido, THE Preset_Catalog SHALL ordenar os Programas com os recomendados para esse Objetivo primeiro.
2. THE Preset_Catalog SHALL manter a ordem original do catálogo entre Programas do mesmo grupo (recomendados ou não).
3. WHEN o Objetivo do perfil é conhecido, THE Presets_Modal SHALL marcar cada Programa recomendado com o texto "Recomendado para você".
4. IF o Objetivo do perfil não pôde ser carregado, THEN THE Presets_Modal SHALL listar todos os Programas na ordem do catálogo sem marcar nenhum como recomendado.

### Requirement 4: Acesso pela lista de fichas

**User Story:** Como usuário, quero abrir os modelos prontos a partir da lista de fichas, para aplicar um programa sem sair da aba Treino.

#### Acceptance Criteria

1. THE Template_List SHALL exibir o botão "Modelos prontos" junto aos botões "Nova ficha" e "Histórico".
2. WHEN o usuário aciona "Modelos prontos", THE Template_List SHALL abrir o Presets_Modal.
3. WHEN o Presets_Modal abre, THE Presets_Modal SHALL carregar o Catalogo_Exercicios e o Objetivo do perfil.
4. WHILE o Catalogo_Exercicios está carregando, THE Presets_Modal SHALL exibir um indicador de carregamento.
5. IF o carregamento do Catalogo_Exercicios falha, THEN THE Presets_Modal SHALL exibir a mensagem de carga genérica com o botão "Tentar novamente".
6. THE Presets_Modal SHALL exibir, para cada Programa, nome, nível, frequência semanal e as Fichas Modelo com o `Focus` e os nomes dos exercícios de cada uma.
7. WHEN o usuário aciona fechar, THE Presets_Modal SHALL fechar sem gravar nenhuma ficha.
8. THE Template_List SHALL permanecer sem alteração em `src/app/(tabs)/_layout.tsx` e sem novas rotas.

### Requirement 5: Aplicação do programa

**User Story:** Como usuário, quero aplicar um programa com um toque, para ter todas as fichas criadas na minha conta.

#### Acceptance Criteria

1. THE Presets_Modal SHALL exibir o botão "Aplicar programa" em cada Programa.
2. WHEN o usuário aciona "Aplicar programa" e o Preset_Resolver não registra avisos, THE Presets_Modal SHALL chamar Save_Template uma vez por Rascunho_Ficha, em sequência e na ordem do Programa.
3. IF o Preset_Resolver registra avisos para o Programa, THEN THE Presets_Modal SHALL exibir cada aviso e desabilitar "Aplicar programa" desse Programa.
4. WHEN uma ficha já existe com o mesmo nome de uma Ficha_Modelo, THE Presets_Modal SHALL pular essa ficha e não chamar Save_Template para ela.
5. IF todas as fichas do Programa já existem, THEN THE Presets_Modal SHALL exibir "Programa já aplicado" e desabilitar "Aplicar programa" desse Programa.
6. WHILE uma aplicação está em andamento, THE Presets_Modal SHALL desabilitar todos os botões "Aplicar programa" e o fechamento do modal, e indicar ocupado no botão acionado.
7. WHEN todas as chamadas a Save_Template terminam sem erro, THE Presets_Modal SHALL fechar e THE Template_List SHALL recarregar a lista de fichas.
8. IF uma chamada a Save_Template falha, THEN THE Presets_Modal SHALL interromper as chamadas restantes e exibir a mensagem de erro de salvamento genérica com a quantidade de fichas já gravadas.
9. IF uma chamada a Save_Template falha, THEN THE Template_List SHALL recarregar a lista de fichas ao fechar o modal, para mostrar as fichas já gravadas.
10. THE Presets_Modal SHALL gravar somente pelo Save_Template, sem escrever em `exercises` e sem alterar `src/db/schema.sql`.

### Requirement 6: Testes automatizados

**User Story:** Como desenvolvedor, quero testes que falhem quando um programa usar um exercício inexistente ou um valor inválido, para não enviar um modelo quebrado.

#### Acceptance Criteria

1. THE teste do Preset_Catalog SHALL ler os nomes de exercício do Seed_File e falhar se algum Item_Modelo usa um nome ausente do arquivo.
2. THE teste do Preset_Catalog SHALL falhar se algum Item_Modelo não passa no Validador_Item.
3. THE teste do Preset_Catalog SHALL verificar que cada Programa tem identificador único, Fichas com itens e Objetivos Recomendados, e que cada Objetivo tem ao menos um Programa recomendado.
4. THE teste do Preset_Catalog SHALL verificar que nenhum exercício se repete dentro de uma mesma Ficha_Modelo.
5. THE teste do Preset_Resolver SHALL verificar o mapeamento nome para id com o Catalogo_Exercicios completo e o aviso quando um exercício falta.
6. THE teste da ordenação por Objetivo SHALL verificar que os recomendados vêm primeiro e que a ordem relativa se mantém.
7. THE testes SHALL rodar com `npm test` (Vitest) sem acesso à rede nem ao Supabase.

### Requirement 7: Restrições de escopo

**User Story:** Como mantenedor, quero que a feature não mude o banco nem a navegação, para reduzir o risco do lançamento.

#### Acceptance Criteria

1. THE implementação SHALL manter `src/db/schema.sql` sem alterações.
2. THE implementação SHALL manter `src/app/(tabs)/_layout.tsx` sem alterações.
3. THE implementação SHALL manter `src/db/seed-exercises.sql` sem alterações.
4. THE implementação SHALL funcionar sem novas dependências de pacote.
