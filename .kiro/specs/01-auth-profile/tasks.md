# Implementation Plan

## Overview

Implementação em TypeScript, na ordem: domínio puro com testes, cliente Supabase e store de sessão, rotas de auth e tabs, tela Corpo e roteiro manual no Expo Go. Tarefas marcadas com `*` são opcionais (testes de propriedade com `vitest` + `fast-check`, mínimo 100 execuções). Nenhuma tarefa roda build EAS.

## Tasks

- [ ] 1. Setup do Vitest e módulos de domínio
  - [x] 1.1 Instalar dependências e configurar o Vitest
    - Instalar `vitest` e `fast-check` como devDependencies e registrar `react-native-svg` em `dependencies` (peer de `lucide-react-native`), usando `npx @expo/agent-cli install`; se a CLI não aceitar devDependencies, usar `npm install -D`.
    - Adicionar o script `"test": "vitest --run"` em `package.json`.
    - Criar `vitest.config.ts` na raiz com `environment: 'node'` e `include: ['src/domain/**/*.test.ts']`.
    - _Requirements: 4.2_
  - [x] 1.2 Criar `src/domain/metrics.ts` com tipos, `bmi` e `ageInYears`
    - Exportar `Sex`, `Goal`, `WeightEntry`, `MovingAveragePoint`.
    - `bmi`: `weightKg / (heightCm / 100) ** 2` sem arredondamento; `null` para entradas não finitas ou `<= 0`.
    - `ageInYears`: interpreta `YYYY-MM-DD` por componentes, valida existência no calendário, retorna anos completos; `null` para data inválida ou `birthDate > referenceDate`.
    - _Requirements: 5.1, 5.2, 5.3, 6.3, 6.6_
  - [x] 1.3 Adicionar `bmr`, `PROTEIN_G_PER_KG` e `suggestedProteinG` em `metrics.ts`
    - `bmr`: `10·w + 6,25·h − 5·idade + (M ? 5 : −161)`; `null` para peso ou altura inválidos, `sex` ausente ou idade `null`.
    - `suggestedProteinG`: `Math.round(weightKg × fator)` com fatores 2,0 / 2,2 / 1,8; `null` para peso inválido.
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 1.4 Adicionar `movingAverage7d` em `metrics.ts`
    - Descartar pesos inválidos, agrupar por `date` com média diária, ordenar por `date` crescente e calcular a média das médias diárias na janela inclusiva `[d − 6, d]` com `Date.UTC`.
    - Retornar um ponto por data distinta, sem mutar a entrada; lista vazia para entrada vazia.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_
  - [ ]* 1.5 Escrever teste de propriedade para o IMC em `src/domain/metrics.test.ts`
    - **Property 1: IMC segue a fórmula e rejeita entradas inválidas**
    - **Validates: Requirements 5.1, 5.2, 5.3**
  - [ ]* 1.6 Escrever teste de propriedade para a idade em `metrics.test.ts`
    - **Property 2: Idade em anos completos**
    - **Validates: Requirements 6.3, 6.6**
  - [ ]* 1.7 Escrever teste de propriedade para a TMB em `metrics.test.ts`
    - **Property 3: TMB de Mifflin-St Jeor**
    - **Validates: Requirements 6.1, 6.2, 6.4, 6.5, 6.6**
  - [ ]* 1.8 Escrever teste de propriedade para a meta de proteína em `metrics.test.ts`
    - **Property 4: Meta sugerida de proteína**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
  - [ ]* 1.9 Escrever teste de propriedade da média móvel contra modelo de referência em `metrics.test.ts`
    - **Property 5: Média móvel equivale ao modelo de referência**
    - **Validates: Requirements 8.3, 8.4, 8.7**
  - [ ]* 1.10 Escrever teste de propriedade da estrutura da média móvel em `metrics.test.ts`
    - **Property 6: Estrutura da média móvel**
    - **Validates: Requirements 8.1, 8.2, 8.5, 8.6, 8.8**
  - [x] 1.11 Criar `src/domain/body-forms.ts` com tipos, `parseDecimal`, `isValidIsoDate` e `emptyMeasurementForm`
    - Definir `ProfileFormInput`, `ProfilePayload`, `MeasurementFormInput`, `MeasurementPayload` e `ValidationResult`.
    - `parseDecimal`: `trim`, vírgula para ponto, vazio ou não numérico retorna `null`.
    - `isValidIsoDate`: exige `/^\d{4}-\d{2}-\d{2}$/` e compara `getUTCFullYear/Month/Date` de `Date.UTC` com os componentes originais.
    - `emptyMeasurementForm(today)`: `measuredAt = today`, `source = 'balanca'`, demais campos vazios.
    - _Requirements: 9.7, 10.2, 10.8_
  - [x] 1.12 Adicionar `validateProfileForm` em `body-forms.ts`
    - Nome obrigatório; altura em `[100, 250]`; data de nascimento com `isValidIsoDate` e `<= today`; metas inteiras `> 0`; opcionais em branco viram `null`; `displayName` gravado com `trim`.
    - Mensagens "Campo obrigatório" e "Valor inválido" por campo.
    - _Requirements: 9.5, 9.6, 9.7, 9.8_
  - [x] 1.13 Adicionar `validateMeasurementForm` em `body-forms.ts`
    - Data com `isValidIsoDate` e `<= today`; peso obrigatório em `[20, 400]`; cintura em `[30, 250]`; gordura em `[1, 80]`; massa magra, gordura visceral (`< 1000`) e TMB (inteiro) `> 0`; opcionais em branco e `notes` em branco viram `null`.
    - _Requirements: 10.4, 10.5, 10.6, 10.7, 10.8, 10.9_
  - [ ]* 1.14 Escrever teste de propriedade da validação de perfil em `src/domain/body-forms.test.ts`
    - **Property 7: Validação do formulário de perfil**
    - **Validates: Requirements 9.5, 9.6, 9.7, 9.8**
  - [ ]* 1.15 Escrever teste de propriedade da validação de medição em `body-forms.test.ts`
    - **Property 8: Validação do formulário de medição**
    - **Validates: Requirements 10.4, 10.5, 10.6, 10.7, 10.8**
  - [ ]* 1.16 Escrever teste de propriedade de opcionais em branco e decimais em `body-forms.test.ts`
    - **Property 9: Campos opcionais em branco viram null e decimais aceitam vírgula**
    - **Validates: Requirements 10.9**
  - [ ]* 1.17 Escrever teste de propriedade de `isValidIsoDate` em `body-forms.test.ts`
    - **Property 10: Validação de data real no calendário**
    - **Validates: Requirements 9.7, 10.8**
  - [x] 1.18 Checkpoint: rodar `npx vitest --run`
    - Garantir que os testes existentes passam; perguntar ao usuário em caso de dúvida.

- [ ] 2. Cliente Supabase e store de sessão
  - [x] 2.1 Criar `src/lib/supabase.ts`
    - `createClient` com `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `storage: AsyncStorage`, `autoRefreshToken: true`, `persistSession: true`, `detectSessionInUrl: false`.
    - Lançar `Error("Variável de ambiente ausente: <NOME>")` quando a variável estiver ausente ou vazia.
    - Listener `AppState`: `startAutoRefresh()` em `active` e `stopAutoRefresh()` nos demais estados; iniciar se o estado atual for `active`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_
  - [x] 2.2 Criar `src/lib/session-store.ts` (Zustand)
    - Estado `status: 'loading' | 'ready'` e `session: Session | null`.
    - `init()` lê `getSession()` (falha resulta em `session: null`), define `status: 'ready'`, assina `onAuthStateChange` e retorna a função de unsubscribe.
    - _Requirements: 3.1, 3.4_
  - [x] 2.3 Checkpoint: rodar `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint`
    - Corrigir erros nos arquivos da spec; perguntar ao usuário em caso de dúvida.

- [ ] 3. Rotas de auth e navegação em tabs
  - [x] 3.1 Criar `src/components/placeholder-tab.tsx` e as telas `src/app/(tabs)/workout.tsx`, `running.tsx` e `nutrition.tsx`
    - `PlaceholderTab({ title })` exibe o título e o texto "Em breve", usando `useTheme()`.
    - Cada tela usa `PlaceholderTab` com os títulos "Treino", "Corrida" e "Comida".
    - _Requirements: 4.4_
  - [x] 3.2 Criar `src/app/(auth)/_layout.tsx`
    - `Stack` com `headerShown: false`.
    - _Requirements: 2.1_
  - [x] 3.3 Criar `src/app/(auth)/login.tsx`
    - Campos de e-mail e senha (texto oculto) e botão "Entrar".
    - Campos vazios exibem "Campo obrigatório" sem chamar o Supabase.
    - `signInWithPassword` com `email.trim()`; botão desabilitado e indicador durante a requisição.
    - Mapear erros: `isAuthRetryableFetchError` para "Sem conexão. Tente novamente" (preserva os campos), `invalid_credentials` para "E-mail ou senha incorretos", outros para "Não foi possível entrar. Tente novamente".
    - Em sucesso, não navegar; o guard do layout raiz abre `(tabs)`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x] 3.4 Reescrever `src/app/_layout.tsx` e remover `src/app/explore.tsx`
    - Manter `ThemeProvider`, `SplashScreen.preventAutoHideAsync()` e `AnimatedSplashOverlay`.
    - Chamar `useSessionStore.init()` uma vez; com `status === 'loading'`, renderizar apenas um indicador de carregamento.
    - Com `status === 'ready'`, renderizar `Stack` com `headerShown: false`, `Stack.Screen name="index"`, `Stack.Protected guard={!!session}` para `(tabs)` e `Stack.Protected guard={!session}` para `(auth)`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [x] 3.5 Substituir `src/app/index.tsx` por um redirecionamento
    - `<Redirect href={session ? '/body' : '/login'} />`.
    - _Requirements: 3.2, 3.3_
  - [x] 3.6 Criar `src/app/(tabs)/_layout.tsx` e um `src/app/(tabs)/body.tsx` mínimo
    - `Tabs` com `initialRouteName="body"`, `headerShown: false`, cores ativa e inativa via `useTheme()`.
    - Telas na ordem: `workout` (Treino, `Dumbbell`), `running` (Corrida, `Footprints`), `nutrition` (Comida, `Utensils`), `body` (Corpo, `Scale`), com ícones de `lucide-react-native`.
    - `body.tsx` mínimo apenas com título, para o `Tabs` resolver a rota; o conteúdo vem na tarefa 4.
    - _Requirements: 4.1, 4.2, 4.3, 4.5_
  - [x] 3.7 Checkpoint: rodar `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint`
    - Corrigir erros nos arquivos da spec; perguntar ao usuário em caso de dúvida.

- [ ] 4. Tela Perfil e Corpo (`src/app/(tabs)/body.tsx`)
  - [x] 4.1 Implementar carregamento de dados e estados de erro
    - Ler `userId` de `useSessionStore`; carregar em paralelo `profiles` (`maybeSingle`) e `body_measurements` ordenadas por `measured_at` e `created_at` decrescentes.
    - Sem Profile, iniciar o formulário vazio com Goal `recomposicao`.
    - Em falha, exibir mensagem de erro e botão "Tentar novamente" que repete o carregamento.
    - _Requirements: 9.1, 9.2, 11.1, 11.6, 11.7_
  - [x] 4.2 Implementar a seção Perfil
    - Campos: nome, sexo (M/F), data de nascimento, altura, Goal (3 opções), meta de calorias, meta de proteína.
    - "Salvar perfil" valida com `validateProfileForm(input, today)`, mostra erros por campo e faz `upsert` com `id = userId`.
    - Botão desabilitado durante a gravação; confirmação de sucesso; em falha, mensagem de erro preservando os valores.
    - _Requirements: 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10_
  - [x] 4.3 Implementar a seção Resumo
    - Exibir IMC e TMB (medição mais recente, altura, sexo e data de nascimento) e a meta sugerida de proteína (medição mais recente e Goal selecionado), via `metrics.ts`.
    - "Usar sugestão" preenche o campo de meta de proteína sem gravar o Profile.
    - _Requirements: 9.11, 9.12, 9.13_
  - [x] 4.4 Implementar a seção Nova medição
    - Campos: data, peso, cintura, % gordura, massa magra, gordura visceral, TMB, fonte (`balanca`/`bioimpedancia`), observações; inicializar com `emptyMeasurementForm(today)`.
    - "Registrar medição" valida com `validateMeasurementForm(input, today)` e faz `insert` com `user_id = userId`.
    - Em sucesso: limpar o formulário, recarregar o histórico e exibir confirmação. Em falha: mensagem de erro preservando os valores. Botão desabilitado durante a requisição.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11_
  - [x] 4.5 Implementar a seção Histórico
    - Listar data, peso, média móvel de 7 dias (de `movingAverage7d` sobre todas as medições carregadas) e cintura quando existir.
    - Indicador de carregamento enquanto carrega; texto "Nenhuma medição registrada" quando vazio.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - [x] 4.6 Implementar o botão "Sair"
    - Chamar `supabase.auth.signOut()`; o guard redireciona ao login.
    - _Requirements: 3.4, 3.5_
  - [x] 4.7 Checkpoint: rodar `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint`
    - Corrigir erros nos arquivos da spec; perguntar ao usuário em caso de dúvida.

- [ ] 5. Roteiro de validação manual no Expo Go
  - [ ] 5.1 Preparar o ambiente
    - Confirmar `.env` com `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `src/db/schema.sql` aplicado no Supabase e as 2 contas criadas no painel.
    - Rodar `npx expo start` e abrir no Expo Go. Não rodar EAS.
    - _Requirements: 1.1_
  - [ ] 5.2 Validar sessão, login e proteção de rotas
    - Remover uma variável do `.env` e conferir que o erro nomeia a variável.
    - Login com campos vazios, senha errada, modo avião e credenciais corretas; fechar e reabrir o app mantém a sessão.
    - Sem sessão, abrir `/body` leva ao login; com sessão, abrir `/login` leva a Corpo; "Sair" volta ao login.
    - Deixar o app em segundo plano por alguns minutos e voltar: a sessão continua válida.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5_
  - [ ] 5.3 Validar as tabs
    - Quatro tabs na ordem Treino, Corrida, Comida, Corpo; ícones lucide; Corpo abre primeiro; aba ativa destacada; placeholders com "Em breve".
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [ ] 5.4 Validar o perfil
    - Salvar perfil novo, editar e reabrir; testar nome vazio, altura fora de 100 a 250, data inexistente (`2026-02-31`), data futura e metas inválidas; falha de rede preserva os valores.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10_
  - [ ] 5.5 Validar medições, resumo e histórico
    - Registrar medição só com peso e outra com bioimpedância completa; testar limites inválidos e data futura; conferir média 7d com duas medições no mesmo dia.
    - Conferir IMC, TMB, proteína sugerida e "Usar sugestão"; estados de carregamento, vazio e erro com "Tentar novamente".
    - _Requirements: 9.11, 9.12, 9.13, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_
  - [ ] 5.6 Validar o isolamento entre usuários
    - Entrar com a segunda conta e confirmar que perfil e medições da primeira não aparecem.
    - _Requirements: 9.1, 11.1_
  - [ ] 5.7 Checkpoint final: `npx vitest --run`, `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint`
    - Garantir que tudo passa; perguntar ao usuário em caso de dúvida.

## Notes

- Tarefas com `*` são opcionais e podem ser puladas para um MVP mais rápido.
- Cada teste de propriedade leva o comentário `// Feature: 01-auth-profile, Property N: <título>` e usa no mínimo 100 execuções.
- Telas, navegação, sessão e integração com Supabase não têm teste automatizado; são cobertas pelo grupo 5.
- Instalar pacotes só com `npx @expo/agent-cli install`; o único fallback previsto é `npm install -D` para devDependencies.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["1.3", "1.5", "1.11", "2.2", "3.1", "3.2", "3.3"] },
    { "id": 3, "tasks": ["1.4", "1.6", "1.12", "2.3", "3.4", "3.5", "3.6"] },
    { "id": 4, "tasks": ["1.7", "1.13", "1.14", "3.7"] },
    { "id": 5, "tasks": ["1.8", "1.15", "4.1"] },
    { "id": 6, "tasks": ["1.9", "1.16", "4.2"] },
    { "id": 7, "tasks": ["1.10", "1.17", "4.3"] },
    { "id": 8, "tasks": ["1.18", "4.4"] },
    { "id": 9, "tasks": ["4.5"] },
    { "id": 10, "tasks": ["4.6"] },
    { "id": 11, "tasks": ["4.7"] },
    { "id": 12, "tasks": ["5.1"] },
    { "id": 13, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6"] },
    { "id": 14, "tasks": ["5.7"] }
  ]
}
```
