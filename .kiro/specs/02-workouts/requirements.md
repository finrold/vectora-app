# Requirements Document

## Introduction

Esta spec define o treino de força da aba Treino do Vectora (`src/app/(tabs)/workout.tsx`). O usuário cria fichas de treino (templates), executa sessões a partir delas, registra séries, vê o último desempenho de cada exercício com uma sugestão de dupla progressão e consulta o histórico de sessões concluídas.

O módulo reaproveita as tabelas `exercises`, `workout_templates`, `workout_template_items`, `workout_sessions` e `workout_set_logs` definidas em `src/db/schema.sql`. O isolamento entre usuários vem das políticas de RLS baseadas em `auth.uid()`. Regras de negócio puras ficam em `src/domain/`, sem imports de React ou de UI, e são cobertas por testes Vitest e fast-check.

Padrões já fechados e reaproveitados: datas na UI em dd-mm-aaaa e persistidas em ISO, com os helpers de `src/domain/body-forms.ts`; cores de status de `src/constants/status-colors.ts` com contraste acessível nos temas claro e escuro; erros do Supabase passando por `throwSupabaseError` de `src/lib/supabase-error.ts`.

Fora de escopo nesta spec: corrida, alimentação, substituição de exercício (`substituted_from_id`), timer de descanso e modo offline. O módulo é online-first: ler e gravar dados de treino exige conexão com o Supabase. O modo offline, com SQLite e fila de sincronização, fica para uma spec futura.

## Glossary

- **Aplicativo**: o app Vectora, com a aba Treino como superfície desta spec.
- **Catálogo de Exercícios**: o conjunto de linhas da tabela `exercises`, compartilhado por todos os usuários e somente leitura para o Aplicativo.
- **Exercício**: uma linha do Catálogo de Exercícios, com `name`, `muscle_group`, `movement_pattern`, `equipment` e `is_lower_body`.
- **Template**: ficha de treino do usuário (ex.: "Superior A"), com `name` e `focus` (`superior`, `inferior` ou `fullbody`). Corresponde a uma linha de `workout_templates`.
- **Item do Template**: um exercício dentro de um Template, com a meta de séries (`target_sets`), a faixa de repetições (`rep_min` a `rep_max`), o passo de carga (`load_step_kg`), o descanso (`rest_seconds`) e a posição (`position`).
- **Sessão**: uma execução de um Template em uma data. Corresponde a uma linha de `workout_sessions`.
- **Sessão em Andamento**: Sessão com `finished_at` nulo.
- **Sessão Concluída**: Sessão com `finished_at` preenchido.
- **Sessão Descartada**: Sessão em Andamento excluída pelo usuário. A linha de `workout_sessions` é apagada e as Séries saem em cascata. A Sessão não aparece no histórico.
- **Série**: uma linha de `workout_set_logs`, com carga em kg, repetições e RIR. Uma Série registrada está concluída.
- **RIR**: repetições em reserva ao final da série, um inteiro de 0 a 5. É gravado em `rpe` como `10 - RIR`.
- **Carga de Referência**: a maior carga registrada para um Exercício na última Sessão Concluída que contém esse Exercício.
- **Série de Referência**: uma Série do Exercício, na última Sessão Concluída, cuja carga é igual à Carga de Referência.
- **Dupla Progressão**: regra que sugere aumentar a carga quando as Séries de Referência atingem o topo da faixa de repetições do Item do Template.
- **Sugestão de Dupla Progressão**: resultado da regra, que indica aumentar a carga, manter a carga ou não ter histórico.
- **Volume**: soma de `weight_kg × reps` de todas as Séries de uma Sessão.
- **Lógica de Domínio**: funções puras em `src/domain/`.
- **Data de Exibição**: a data de `started_at` no fuso horário do dispositivo, exibida em dd-mm-aaaa.

## Requirements

### Requirement 1: Catálogo de Exercícios

**User Story:** Como usuário, quero escolher exercícios de um catálogo com grupo muscular, padrão de movimento e equipamento, para montar meus treinos sem depender de serviços externos.

#### Acceptance Criteria

1.1 THE Catálogo de Exercícios SHALL conter os exercícios definidos no arquivo de seed `src/db/seed-exercises.sql`, sem chamadas a APIs externas.
1.2 THE Catálogo de Exercícios SHALL cobrir os valores de `muscle_group`, `movement_pattern` e `equipment` usados por seus exercícios, incluindo exercícios de peso corporal (`equipment = 'peso_corporal'`), e informar `is_lower_body` para cada exercício.
1.3 WHEN o arquivo de seed é executado mais de uma vez, THE seed SHALL manter um único registro por `name`, sem criar duplicatas.
1.4 WHEN o usuário abre o seletor de exercícios do Template, THE Aplicativo SHALL listar os exercícios agrupados ou filtrados por `muscle_group`.
1.5 WHILE o usuário está autenticado, THE Aplicativo SHALL ler a tabela `exercises` e SHALL NOT enviar inserções, atualizações ou exclusões para ela.

### Requirement 2: Templates de treino

**User Story:** Como usuário, quero criar, editar e excluir fichas de treino (ex.: A, B, C) com exercícios e metas, para reutilizá-las nas sessões.

#### Acceptance Criteria

2.1 WHEN o usuário cria um Template, THE Aplicativo SHALL gravar uma linha em `workout_templates` com `name`, `focus` e `user_id` igual a `auth.uid()`.
2.2 WHEN o usuário adiciona um exercício a um Template, THE Aplicativo SHALL gravar um Item do Template com `position`, `target_sets`, `rep_min`, `rep_max`, `load_step_kg` e `rest_seconds`.
2.3 IF `name` estiver vazio, `target_sets` estiver fora de 1 a 10, `rep_min` estiver fora de 1 a 30, `rep_max` estiver fora de 1 a 50, `rep_min` for maior que `rep_max`, `load_step_kg` estiver fora de 0,25 a 20 ou `rest_seconds` estiver fora de 0 a 600, THEN THE Aplicativo SHALL não salvar e SHALL exibir a mensagem de erro no campo correspondente.
2.4 WHEN o usuário salva a edição de um Template, THE Aplicativo SHALL aplicar as alterações do Template e de seus itens em uma única operação, para que nenhum salvamento parcial fique gravado.
2.5 WHEN o usuário confirma a exclusão de um Template, THE Aplicativo SHALL excluir o Template e seus Itens, e SHALL manter as Sessões existentes com `template_id` nulo.
2.6 WHILE o usuário está autenticado, THE Aplicativo SHALL listar somente os Templates cujo `user_id` é igual a `auth.uid()`.

### Requirement 3: Execução de sessão

**User Story:** Como usuário, quero iniciar uma sessão a partir de um Template, registrar cada série com carga, repetições e RIR, e finalizar a sessão.

#### Acceptance Criteria

3.1 WHEN o usuário inicia uma sessão a partir de um Template, THE Aplicativo SHALL criar uma Sessão com `template_id` do Template, `focus` copiado do Template e `started_at` igual ao instante atual.
3.2 IF o usuário já tem uma Sessão em Andamento, THEN THE Aplicativo SHALL abrir essa Sessão em vez de criar outra.
3.3 WHEN o usuário registra uma Série, THE Aplicativo SHALL gravar uma linha em `workout_set_logs` com `exercise_id`, `set_number` igual ao maior número já registrado para esse exercício na Sessão mais um, `weight_kg`, `reps` e `user_id` igual a `auth.uid()`.
3.4 WHEN o usuário digita a carga com vírgula ou com ponto como separador decimal, THE Aplicativo SHALL interpretar os dois formatos como o mesmo valor (ex.: "22,5" e "22.5" resultam em 22,5 kg).
3.5 IF a carga estiver vazia, não for numérica, for menor que 0 kg ou for maior que 500 kg, OR IF as repetições não forem um inteiro de 1 a 100, THEN THE Aplicativo SHALL não gravar a Série e SHALL exibir a mensagem de erro no campo correspondente.
3.6 WHERE o usuário informa o RIR, THE Aplicativo SHALL gravar `rpe` como `10 - RIR`, e SHALL aceitar apenas inteiros de 0 a 5.
3.7 WHEN o usuário corrige ou remove uma Série de uma Sessão em Andamento, THE Aplicativo SHALL atualizar ou excluir somente essa Série, sem renumerar as demais.
3.8 WHEN o usuário finaliza uma Sessão em Andamento que tem pelo menos uma Série, THE Aplicativo SHALL gravar `finished_at` com o instante atual.
3.9 IF o usuário finaliza uma Sessão em Andamento sem nenhuma Série, THEN THE Aplicativo SHALL pedir confirmação antes de gravar `finished_at`.
3.10 WHILE uma Sessão em Andamento está aberta, THE Aplicativo SHALL exibir cada Item do Template na ordem de `position`, com a meta de séries, a faixa de repetições e a quantidade de Séries já registradas.

3.11 WHEN o usuário escolhe "Descartar sessão" em uma Sessão em Andamento e confirma a ação, THE Aplicativo SHALL excluir a Sessão de `workout_sessions`, SHALL deixar que as Séries sejam removidas em cascata, e SHALL NOT exibir essa Sessão no histórico.
3.12 IF o usuário cancela a confirmação de descarte, THEN THE Aplicativo SHALL manter a Sessão e suas Séries sem alteração.

### Requirement 4: Último treino e sugestão de dupla progressão

**User Story:** Como usuário, quero ver a carga e as repetições da última vez que fiz um exercício e saber quando devo aumentar a carga.

#### Acceptance Criteria

4.1 WHEN o usuário abre um exercício em uma Sessão em Andamento, THE Aplicativo SHALL exibir as Séries da Sessão Concluída mais recente que contém esse exercício, com carga e repetições de cada Série.
4.2 IF o usuário não tem nenhuma Sessão Concluída com o exercício, THEN THE Aplicativo SHALL exibir "Sem histórico" e SHALL NOT exibir Sugestão de Dupla Progressão.
4.3 WHEN há pelo menos `target_sets` Séries de Referência e todas têm `reps` maior ou igual a `rep_max` do Item do Template, THE Lógica de Domínio SHALL retornar a Sugestão de aumento com carga igual à Carga de Referência somada a `load_step_kg` e faixa de repetições iniciando em `rep_min`.
4.4 IF há menos de `target_sets` Séries de Referência, OR IF alguma Série de Referência tem `reps` menor que `rep_max`, THEN THE Lógica de Domínio SHALL retornar a Sugestão de manutenção com a Carga de Referência e a meta de repetições de `rep_min` a `rep_max`.
4.5 WHEN a Sugestão de Dupla Progressão é calculada, THE Lógica de Domínio SHALL considerar somente Séries de Sessões Concluídas do próprio usuário.

### Requirement 5: Resumo de sessão

**User Story:** Como usuário, quero ver o volume total e o número de séries de uma sessão, para acompanhar o quanto treinei.

#### Acceptance Criteria

5.1 WHEN o resumo de uma Sessão é calculado, THE Lógica de Domínio SHALL retornar o Volume como a soma de `weight_kg × reps` de todas as Séries, com duas casas decimais.
5.2 WHEN o resumo de uma Sessão é calculado, THE Lógica de Domínio SHALL retornar o número total de Séries registradas.
5.3 IF a Sessão não tem Séries, THEN THE Lógica de Domínio SHALL retornar Volume igual a 0 e número de Séries igual a 0.

### Requirement 6: Histórico de sessões

**User Story:** Como usuário, quero ver uma lista simples das sessões concluídas, com data, ficha e volume.

#### Acceptance Criteria

6.1 WHEN o usuário abre o histórico, THE Aplicativo SHALL listar somente as Sessões Concluídas do usuário, da mais recente para a mais antiga pela data de `started_at`.
6.2 WHEN o histórico exibe uma Sessão, THE Aplicativo SHALL mostrar a Data de Exibição em dd-mm-aaaa, o nome do Template (ou "Ficha removida" quando `template_id` é nulo), o número de Séries e o Volume.
6.3 IF o usuário não tem Sessões Concluídas, THEN THE Aplicativo SHALL exibir um estado vazio com a instrução para iniciar uma sessão.

### Requirement 7: Datas, cores e erros

**User Story:** Como usuário, quero datas no formato brasileiro, cores legíveis nos dois temas e mensagens claras quando algo falha.

#### Acceptance Criteria

7.1 THE Aplicativo SHALL exibir todas as datas da aba Treino em dd-mm-aaaa, usando `isoToBrDate` e `brDateToIso` de `src/domain/body-forms.ts`.
7.2 THE Aplicativo SHALL gravar datas no Supabase em formato ISO: `AAAA-MM-DD` para datas e `timestamptz` ISO para instantes.
7.3 THE Aplicativo SHALL usar as cores de `src/constants/status-colors.ts` para os estados de Sessão e de Sugestão, com contraste mínimo de 4,5:1 entre texto e fundo nos temas claro e escuro.
7.4 WHEN uma chamada ao Supabase falha, THE Aplicativo SHALL passar o erro por `throwSupabaseError` com um rótulo de contexto (ex.: `workouts.saveTemplate`) e SHALL exibir uma mensagem em português que não expõe detalhes técnicos.

### Requirement 8: Isolamento por usuário

**User Story:** Como usuário, quero que meus treinos fiquem visíveis somente para mim.

#### Acceptance Criteria

8.1 WHILE o usuário está autenticado, THE Aplicativo SHALL ler e gravar Templates, Sessões e Séries somente com `user_id` igual a `auth.uid()`, e SHALL depender das políticas de RLS de `src/db/schema.sql` para impor esse limite.
8.2 WHEN o Aplicativo grava uma linha em `workout_templates`, `workout_sessions` ou `workout_set_logs`, THE Aplicativo SHALL preencher `user_id` com `auth.uid()`.
8.3 WHEN o Aplicativo grava um Item do Template, THE Aplicativo SHALL referenciar somente um Template que pertence ao usuário autenticado.
8.4 THE schema SHALL conceder EXECUTE da função `save_workout_template` somente para `authenticated`, revogando o EXECUTE de `public` e de `anon`, e SHALL NOT exigir GRANT adicional para os índices novos, que herdam o acesso da tabela.

### Requirement 9: Lógica pura e testes

**User Story:** Como desenvolvedor, quero as regras de treino testadas de forma isolada, para que a UI não precise ser exercitada para validar a lógica.

#### Acceptance Criteria

9.1 THE Lógica de Domínio para Dupla Progressão, Volume, resumo de Sessão e conversão de datas SHALL ficar em `src/domain/` sem imports de React, de React Native ou do cliente Supabase.
9.2 WHEN a suíte de testes roda, THE suíte SHALL incluir testes de exemplo com Vitest e testes de propriedade com fast-check, com no mínimo 100 execuções por propriedade.
9.3 THE Lógica de Domínio SHALL ser a única fonte das regras de Dupla Progressão e Volume usadas pela UI.

### Requirement 10: Fluxo testável no Expo Go

**User Story:** Como usuário de teste, quero validar o fluxo de treino no Expo Go, sem build EAS.

#### Acceptance Criteria

10.1 THE Aplicativo SHALL funcionar no Expo Go usando somente módulos nativos já incluídos no Expo Go, sem exigir build de desenvolvimento.
10.2 WHEN o usuário completa o fluxo de Template, Sessão, Série, Histórico, THE Aplicativo SHALL manter a navegação na aba Treino, sem alterar a estrutura de abas de `src/app/(tabs)/`.
10.3 THE Aplicativo SHALL exigir conexão com o Supabase para ler e gravar dados de treino, sem fila local de sincronização nesta spec.
