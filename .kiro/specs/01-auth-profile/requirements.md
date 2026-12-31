# Requirements Document

## Introduction

Esta spec cobre a base do Vectora: autenticação com Supabase, proteção de rotas, navegação em tabs, funções puras de métricas corporais e a tela de Perfil e Corpo. O app é Expo (React Native) com Expo Router, escrito em TypeScript strict, e usa as tabelas `profiles` e `body_measurements` definidas em `src/db/schema.sql`, isoladas por RLS via `user_id`.

Decisões fechadas:

- As rotas ficam em `src/app/` (convenção do Expo Router neste projeto). Onde o pedido original cita `app/(auth)/login.tsx`, `app/(tabs)/` e `app/(tabs)/body.tsx`, o caminho real é `src/app/(auth)/login.tsx`, `src/app/(tabs)/` e `src/app/(tabs)/body.tsx`.
- Apenas login com e-mail e senha. Não há cadastro no app, as contas dos 2 usuários são criadas no painel do Supabase.
- Cada usuário tem no máximo uma linha em `profiles`, criada pelo próprio app no primeiro salvamento (upsert por `id`).
- Meta sugerida de proteína por objetivo: `recomposicao` 2,0 g/kg, `cutting` 2,2 g/kg, `bulking` 1,8 g/kg, arredondada para inteiro.
- Média móvel de peso: as medições válidas são agrupadas por data e cada data recebe a média diária. A média móvel de cada data é a média simples das médias diárias na janela de 7 dias corridos terminando nessa data (inclusive).
- Datas de formulário são texto `YYYY-MM-DD` e precisam existir no calendário (por exemplo, `2026-02-31` é rejeitada).
- Tabs: Treino, Corrida, Comida e Corpo. Apenas Corpo tem funcionalidade nesta spec e é a rota inicial.
- Validação manual local via Expo Go. Nenhum build EAS faz parte desta spec.

## Glossary

- **Vectora_App**: aplicativo mobile Expo/React Native do Vectora.
- **Supabase_Client**: módulo `src/lib/supabase.ts` que exporta a instância do cliente Supabase.
- **Session**: sessão de autenticação do Supabase, persistida no AsyncStorage.
- **Auth_Guard**: lógica de roteamento que decide entre as rotas `(auth)` e `(tabs)` conforme a Session.
- **Login_Screen**: tela `src/app/(auth)/login.tsx`.
- **Tab_Navigator**: navegação em tabs definida em `src/app/(tabs)/`.
- **Body_Screen**: tela `src/app/(tabs)/body.tsx`, rotulada "Corpo".
- **Placeholder_Tab**: tab sem funcionalidade que exibe apenas título e texto "Em breve".
- **Metrics_Module**: módulo puro `src/domain/metrics.ts`, sem imports de React ou UI.
- **Profile**: linha da tabela `profiles` do usuário autenticado.
- **Body_Measurement**: linha da tabela `body_measurements` do usuário autenticado.
- **Measurement_History**: lista de Body_Measurements ordenada por `measured_at` decrescente.
- **Goal**: campo `goal` do Profile, com valores `recomposicao`, `cutting` ou `bulking`.
- **Moving_Average_Point**: par `{ date, value }` produzido pela média móvel de 7 dias.

## Requirements

### Requirement 1: Cliente Supabase com sessão persistida

**User Story:** Como usuário, quero que minha sessão permaneça ativa ao reabrir o app, para não precisar fazer login a cada uso.

#### Acceptance Criteria

1. THE Supabase_Client SHALL ser criado com a URL de `EXPO_PUBLIC_SUPABASE_URL` e a chave anônima de `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
2. THE Supabase_Client SHALL persistir a Session usando AsyncStorage.
3. THE Supabase_Client SHALL renovar o token de acesso automaticamente.
4. THE Supabase_Client SHALL desabilitar a detecção de sessão por URL.
5. IF `EXPO_PUBLIC_SUPABASE_URL` ou `EXPO_PUBLIC_SUPABASE_ANON_KEY` estiver ausente ou vazia, THEN THE Supabase_Client SHALL lançar um erro cujo texto nomeia a variável ausente.
6. WHILE o Vectora_App estiver em primeiro plano, THE Supabase_Client SHALL manter a renovação automática de token ativa.
7. WHILE o Vectora_App estiver em segundo plano, THE Supabase_Client SHALL manter a renovação automática de token pausada.

### Requirement 2: Login com e-mail e senha

**User Story:** Como usuário, quero entrar com e-mail e senha, para acessar meus dados.

#### Acceptance Criteria

1. THE Login_Screen SHALL exibir um campo de e-mail, um campo de senha com texto oculto e um botão "Entrar".
2. WHEN o usuário tocar em "Entrar" com e-mail e senha preenchidos, THE Login_Screen SHALL autenticar via `signInWithPassword` do Supabase_Client.
3. WHILE a autenticação estiver em andamento, THE Login_Screen SHALL desabilitar o botão "Entrar" e exibir um indicador de carregamento.
4. IF o e-mail ou a senha estiver vazio, THEN THE Login_Screen SHALL exibir uma mensagem de campo obrigatório e não chamar o Supabase_Client.
5. IF o Supabase_Client retornar erro de credenciais inválidas, THEN THE Login_Screen SHALL exibir a mensagem "E-mail ou senha incorretos".
6. IF a autenticação falhar por erro de rede, THEN THE Login_Screen SHALL exibir a mensagem "Sem conexão. Tente novamente" e manter os valores digitados.
7. WHEN a autenticação for bem-sucedida, THE Auth_Guard SHALL redirecionar o usuário para a rota inicial de `(tabs)`.

### Requirement 3: Proteção de rotas

**User Story:** Como usuário, quero que as telas do app só abram quando estou autenticado, para manter meus dados protegidos.

#### Acceptance Criteria

1. WHILE a Session estiver sendo restaurada do AsyncStorage, THE Auth_Guard SHALL exibir uma tela de carregamento e não renderizar `(auth)` nem `(tabs)`.
2. WHILE não existir Session, THE Auth_Guard SHALL redirecionar qualquer acesso a rotas de `(tabs)` para a Login_Screen.
3. WHILE existir Session, THE Auth_Guard SHALL redirecionar qualquer acesso a rotas de `(auth)` para a rota inicial de `(tabs)`.
4. WHEN a Session for encerrada, THE Auth_Guard SHALL redirecionar o usuário para a Login_Screen.
5. WHEN o usuário tocar em "Sair" na Body_Screen, THE Vectora_App SHALL encerrar a Session via `signOut` do Supabase_Client.

### Requirement 4: Navegação em tabs

**User Story:** Como usuário, quero uma navegação inferior simples, para chegar rápido às áreas do app.

#### Acceptance Criteria

1. THE Tab_Navigator SHALL exibir quatro tabs na ordem Treino, Corrida, Comida e Corpo.
2. THE Tab_Navigator SHALL usar ícones de `lucide-react-native` em cada tab.
3. THE Tab_Navigator SHALL abrir inicialmente na tab Corpo.
4. WHEN o usuário abrir as tabs Treino, Corrida ou Comida, THE Placeholder_Tab SHALL exibir o título da tab e o texto "Em breve".
5. THE Tab_Navigator SHALL destacar a tab ativa com cor distinta das tabs inativas.

### Requirement 5: Cálculo de IMC

**User Story:** Como usuário, quero ver meu IMC, para acompanhar minha composição corporal.

#### Acceptance Criteria

1. WHEN `weightKg` e `heightCm` forem números finitos maiores que zero, THE Metrics_Module SHALL retornar IMC igual a `weightKg / (heightCm / 100)²`.
2. IF `weightKg` ou `heightCm` não for um número finito maior que zero, THEN THE Metrics_Module SHALL retornar `null` para o IMC.
3. THE Metrics_Module SHALL expor o IMC sem arredondamento e deixar o arredondamento de exibição para a tela.

### Requirement 6: Cálculo de TMB

**User Story:** Como usuário, quero uma estimativa de TMB, para orientar minha meta calórica.

#### Acceptance Criteria

1. WHEN `sex` for `M`, THE Metrics_Module SHALL retornar TMB igual a `10 × weightKg + 6,25 × heightCm − 5 × ageYears + 5`.
2. WHEN `sex` for `F`, THE Metrics_Module SHALL retornar TMB igual a `10 × weightKg + 6,25 × heightCm − 5 × ageYears − 161`.
3. THE Metrics_Module SHALL calcular `ageYears` como a quantidade de aniversários completos entre `birthDate` e uma data de referência recebida como parâmetro.
4. IF `weightKg` ou `heightCm` não for um número finito maior que zero, THEN THE Metrics_Module SHALL retornar `null` para a TMB.
5. IF `sex` for ausente, THEN THE Metrics_Module SHALL retornar `null` para a TMB.
6. IF `birthDate` for ausente, inválida ou posterior à data de referência, THEN THE Metrics_Module SHALL retornar `null` para a TMB.

### Requirement 7: Meta sugerida de proteína

**User Story:** Como usuário, quero uma sugestão de meta diária de proteína, para definir minha meta com base no peso e no objetivo.

#### Acceptance Criteria

1. WHEN `weightKg` for um número finito maior que zero, THE Metrics_Module SHALL retornar a meta de proteína igual a `weightKg × fator`, arredondada para o inteiro mais próximo, em gramas por dia.
2. WHERE o Goal for `recomposicao`, THE Metrics_Module SHALL usar fator 2,0 g/kg.
3. WHERE o Goal for `cutting`, THE Metrics_Module SHALL usar fator 2,2 g/kg.
4. WHERE o Goal for `bulking`, THE Metrics_Module SHALL usar fator 1,8 g/kg.
5. IF `weightKg` não for um número finito maior que zero, THEN THE Metrics_Module SHALL retornar `null` para a meta de proteína.

### Requirement 8: Média móvel de 7 dias do peso

**User Story:** Como usuário, quero a média móvel de 7 dias do meu peso, para ver a tendência sem o ruído diário.

#### Acceptance Criteria

1. THE Metrics_Module SHALL receber uma lista de pares `{ date, weightKg }` com `date` no formato `YYYY-MM-DD` e retornar uma lista de Moving_Average_Points.
2. THE Metrics_Module SHALL retornar uma lista ordenada por `date` crescente, independentemente da ordem de entrada.
3. THE Metrics_Module SHALL calcular a média diária de `weightKg` das entradas válidas de cada `date` distinta.
4. THE Metrics_Module SHALL calcular o valor de cada Moving_Average_Point como a média simples das médias diárias com `date` entre `d − 6` dias e `d` dias, inclusive, onde `d` é a `date` do ponto.
5. THE Metrics_Module SHALL produzir exatamente um Moving_Average_Point por `date` distinta entre as entradas válidas.
6. WHEN a lista de entrada estiver vazia, THE Metrics_Module SHALL retornar uma lista vazia.
7. THE Metrics_Module SHALL ignorar entradas cujo `weightKg` não seja um número finito maior que zero.
8. THE Metrics_Module SHALL não alterar a lista de entrada.

### Requirement 9: Edição de perfil

**User Story:** Como usuário, quero editar meu perfil, para manter meus dados e metas atualizados.

#### Acceptance Criteria

1. WHEN a Body_Screen abrir, THE Body_Screen SHALL carregar o Profile do usuário autenticado e preencher o formulário de perfil.
2. IF o usuário não tiver Profile, THEN THE Body_Screen SHALL exibir o formulário de perfil vazio com Goal `recomposicao`.
3. THE Body_Screen SHALL exibir campos para nome, sexo (`M` ou `F`), data de nascimento, altura em cm, Goal, meta diária de calorias e meta diária de proteína em gramas.
4. WHEN o usuário tocar em "Salvar perfil" com dados válidos, THE Body_Screen SHALL gravar o Profile com `id` igual ao id do usuário autenticado, por upsert.
5. IF o nome estiver vazio, THEN THE Body_Screen SHALL exibir mensagem de campo obrigatório e não gravar o Profile.
6. IF a altura informada estiver fora do intervalo de 100 a 250 cm, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não gravar o Profile.
7. IF a data de nascimento informada não existir no calendário ou for posterior à data atual, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não gravar o Profile.
8. IF as metas de calorias ou proteína informadas não forem inteiros maiores que zero, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não gravar o Profile.
9. WHEN o Profile for gravado, THE Body_Screen SHALL exibir confirmação de sucesso.
10. IF a gravação do Profile falhar, THEN THE Body_Screen SHALL exibir mensagem de erro e manter os valores digitados.
11. WHEN houver altura, sexo, data de nascimento e ao menos uma Body_Measurement, THE Body_Screen SHALL exibir o IMC e a TMB calculados pelo Metrics_Module com a medição mais recente.
12. WHEN houver ao menos uma Body_Measurement, THE Body_Screen SHALL exibir a meta sugerida de proteína calculada pelo Metrics_Module com a medição mais recente e o Goal selecionado.
13. WHEN o usuário tocar em "Usar sugestão" ao lado da meta sugerida de proteína, THE Body_Screen SHALL preencher o campo de meta de proteína com o valor sugerido sem gravar o Profile.

### Requirement 10: Registro de medições corporais

**User Story:** Como usuário, quero registrar peso, cintura e dados de bioimpedância, para acompanhar minha evolução.

#### Acceptance Criteria

1. THE Body_Screen SHALL exibir campos de data da medição, peso em kg, cintura em cm, % de gordura, massa magra em kg, gordura visceral, TMB em kcal, fonte (`balanca` ou `bioimpedancia`) e observações.
2. THE Body_Screen SHALL preencher a data da medição com a data atual e a fonte com `balanca` por padrão.
3. WHEN o usuário tocar em "Registrar medição" com dados válidos, THE Body_Screen SHALL inserir uma Body_Measurement com `user_id` igual ao id do usuário autenticado.
4. IF o peso estiver vazio ou fora do intervalo de 20 a 400 kg, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não inserir a Body_Measurement.
5. IF a cintura for informada e estiver fora do intervalo de 30 a 250 cm, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não inserir a Body_Measurement.
6. IF o % de gordura for informado e estiver fora do intervalo de 1 a 80, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não inserir a Body_Measurement.
7. IF massa magra, gordura visceral ou TMB for informada e não for um número maior que zero, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não inserir a Body_Measurement.
8. IF a data da medição não existir no calendário ou for posterior à data atual, THEN THE Body_Screen SHALL exibir mensagem de valor inválido e não inserir a Body_Measurement.
9. WHEN o usuário deixar um campo opcional em branco, THE Body_Screen SHALL gravar `null` na coluna correspondente.
10. WHEN a Body_Measurement for inserida, THE Body_Screen SHALL limpar o formulário de medição, recarregar a Measurement_History e exibir confirmação de sucesso.
11. IF a inserção da Body_Measurement falhar, THEN THE Body_Screen SHALL exibir mensagem de erro e manter os valores digitados.

### Requirement 11: Histórico de medições

**User Story:** Como usuário, quero ver o histórico das minhas medições, para acompanhar a tendência do peso.

#### Acceptance Criteria

1. WHEN a Body_Screen abrir, THE Body_Screen SHALL carregar as Body_Measurements do usuário autenticado e exibir a Measurement_History.
2. THE Body_Screen SHALL exibir em cada item da Measurement_History a data, o peso, a média móvel de 7 dias do peso e a cintura quando existir.
3. THE Body_Screen SHALL calcular a média móvel de cada item pelo Metrics_Module a partir de todas as Body_Measurements carregadas.
4. WHILE a Measurement_History estiver carregando, THE Body_Screen SHALL exibir um indicador de carregamento.
5. IF o usuário não tiver Body_Measurements, THEN THE Body_Screen SHALL exibir o texto "Nenhuma medição registrada".
6. IF o carregamento do Profile ou da Measurement_History falhar, THEN THE Body_Screen SHALL exibir mensagem de erro e um botão "Tentar novamente".
7. WHEN o usuário tocar em "Tentar novamente", THE Body_Screen SHALL repetir o carregamento do Profile e da Measurement_History.
