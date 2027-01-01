# Implementation Plan

## Overview

O plano corrige a tela preta pós-login e a legibilidade da aba Corpo e inclui os ajustes pedidos: log de erros do Supabase, `backBehavior` das abas, datas em dd-mm-aaaa e rótulo da TMB. A ordem é: reproduzir o defeito, registrar o comportamento a preservar, aplicar a correção e rodar a regressão com Vitest, typecheck e lint.

## Tasks

- [ ] 1. Escrever testes de exploração da condição do defeito
  - **Property 1: Bug Condition** - Aba Corpo ilegível ou ausente, e datas fora do padrão brasileiro
  - **CRITICAL**: estes testes DEVEM FALHAR no código original. Falhar confirma o defeito.
  - **NÃO corrija o código nem os testes quando eles falharem.**
  - Criar `src/constants/status-colors.ts` com `contrastRatio` e `STATUS_COLORS` contendo as cores originais (`#C62828` e `#2E7D32`), e `src/constants/status-colors.test.ts`.
  - Verificar que o contraste de erro e sucesso contra `#212225` (tema escuro) e `#F0F0F3` (tema claro) é no mínimo 4,5. No tema escuro o teste falha com cerca de 2,8 e 3,1.
  - Em `src/domain/body-forms.test.ts`, adicionar um teste que espera `validateMeasurementForm` e `validateProfileForm` aceitarem `31-12-2025` e `31-05-1990` como datas. No código original ele falha com "Valor inválido".
  - No Expo Go, com tema escuro, reproduzir o login e registrar se a tela fica preta, qual rota está ativa e se `index` monta e redireciona. O registro confirma ou refuta a hipótese 1 do design.
  - No Metro, registrar o warning de `backBehavior` e a ausência de log ao forçar uma falha do Supabase.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9_

- [ ] 2. Escrever testes de preservação antes da correção
  - **Property 2: Preservation** - Comportamento fora da condição do defeito
  - **IMPORTANTE**: seguir a metodologia de observação primeiro.
  - Rodar `npm test` no código original e registrar que `body-forms.test.ts` e `metrics.test.ts` passam, exceto os testes de exploração da tarefa 1.
  - Observar e anotar no código original: login sem sessão, estado inicial `loading`, abertura da aba Corpo com sessão salva, logout pelo botão "Sair", títulos e ícones das quatro abas, salvamento de perfil e de medição com sucesso, e a mensagem genérica quando o Supabase falha.
  - Adicionar ao teste de `status-colors` uma verificação de preservação: `contrastRatio` devolve 21 para preto sobre branco e 1 para cores iguais.
  - Resultado esperado: os testes de preservação passam no código original.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_

- [ ] 3. Corrigir a tela preta, o diagnóstico, as datas e os rótulos

  - [x] 3.1 Corrigir o layout raiz em `src/app/_layout.tsx`
    - Exportar `unstable_settings = { anchor: '(tabs)' }`.
    - Criar temas de navegação a partir de `DarkTheme` e `DefaultTheme` com `background`, `card`, `text` e `border` vindos de `Colors`.
    - Aplicar `contentStyle: { backgroundColor: Colors[theme].background }` no `Stack`.
    - Manter `Stack.Protected`, o estado `loading` e a ordem das telas.
    - Antes de editar, consultar `npx @expo/agent-cli docs:search "unstable_settings anchor"` para confirmar o comportamento da âncora no SDK 58.
    - _Bug_Condition: isBugCondition com event = 'login-succeeded'_
    - _Expected_Behavior: Property 1 (2.1, 2.2)_
    - _Preservation: 3.1, 3.3, 3.4, 3.7_
    - _Requirements: 2.1, 2.2, 3.1, 3.3, 3.4, 3.7_

  - [x] 3.2 Corrigir o layout das abas em `src/app/(tabs)/_layout.tsx`
    - Adicionar `backBehavior="initialRoute"` no `<Tabs>`.
    - Adicionar `sceneStyle: { backgroundColor: colors.background }` em `screenOptions` e `borderTopColor: colors.backgroundSelected` em `tabBarStyle`.
    - Manter `unstable_settings = { anchor: 'body' }` e as quatro abas com título e ícone.
    - Confirmar nos docs do SDK 58 que `backBehavior` e `sceneStyle` são opções válidas de `Tabs`.
    - _Bug_Condition: isBugCondition com event = 'tabs-mounted' ou sceneBackgroundNotDefined_
    - _Expected_Behavior: Property 1 (2.2, 2.6) e 2.8_
    - _Preservation: 3.5_
    - _Requirements: 2.2, 2.6, 2.8, 3.5_

  - [x] 3.3 Registrar erros do Supabase em `src/lib/supabase-error.ts` e `src/lib/body-repository.ts`
    - Criar `throwSupabaseError(context, error): never` que, com `__DEV__` verdadeiro, chama `console.error` com o contexto e os campos `code`, `message`, `details` e `hint`, e depois lança o mesmo objeto de erro.
    - Em `body-repository.ts`, trocar cada `throw error` por `throwSupabaseError` em `fetchProfile`, `upsertProfile`, `fetchMeasurements` e `insertMeasurement`, com contextos que nomeiem a tabela e a operação.
    - Não mudar as assinaturas nem o tratamento de erro em `body.tsx`.
    - _Bug_Condition: isBugCondition com event = 'supabase-failed'_
    - _Expected_Behavior: Property 5 (2.7)_
    - _Preservation: 3.8_
    - _Requirements: 2.7, 3.8_

  - [x]* 3.4 Escrever teste de propriedade para o diagnóstico de erros
    - **Property 5: Diagnóstico de erros do Supabase**
    - Criar `src/lib/supabase-error.test.ts` com `fast-check`, no mínimo 100 iterações.
    - Gerar erros com `message` e `code`, `details`, `hint` presentes ou ausentes. Definir `globalThis.__DEV__ = true` e espiar `console.error`.
    - Verificar que `console.error` é chamado uma vez com o contexto e os quatro campos, e que o objeto lançado é o mesmo recebido.
    - **Validates: Requirements 2.7, 3.8**
    - _Requirements: 2.7, 3.8_

  - [x] 3.5 Adicionar conversão de datas BR e ISO em `src/domain/body-forms.ts`
    - Criar `brDateToIso(text)` e `isoToBrDate(iso)` conforme o design.
    - Fazer `validateProfileForm` e `validateMeasurementForm` converterem `birthDate` e `measuredAt` com `brDateToIso`, compararem com `today` em ISO e gravarem `birth_date` e `measured_at` em AAAA-MM-DD.
    - Fazer `emptyMeasurementForm(today)` devolver `measuredAt` em dd-mm-aaaa.
    - Manter `isValidIsoDate`, `parseDecimal`, as faixas numéricas e as mensagens de erro.
    - _Bug_Condition: isBugCondition com event IN ['date-typed', 'date-displayed']_
    - _Expected_Behavior: Properties 3 e 4 (2.9, 2.10, 2.11)_
    - _Preservation: 3.9, 3.10_
    - _Requirements: 2.9, 2.10, 2.11, 3.9, 3.10_

  - [x]* 3.6 Escrever testes de propriedade para as datas e atualizar `src/domain/body-forms.test.ts`
    - **Property 3: Round trip entre data ISO e data BR**
    - **Property 4: Validação de datas no formato dd-mm-aaaa**
    - Atualizar geradores e referências de `birthDate` e `measuredAt` para o formato dd-mm-aaaa, mantendo `today` em ISO. Atualizar o teste de `emptyMeasurementForm` para esperar a data BR.
    - Adicionar as propriedades 3 e 4 com geradores de datas reais entre 1900 e 2100, datas inexistentes, formatos errados e texto arbitrário. Usar no mínimo 100 iterações.
    - Verificar que o payload traz `birth_date` e `measured_at` em AAAA-MM-DD.
    - Manter as propriedades existentes de números, opcionais e `isValidIsoDate`.
    - **Validates: Requirements 2.9, 2.10, 2.11, 3.9, 3.10**
    - _Requirements: 2.9, 2.10, 2.11, 3.9, 3.10_

  - [x] 3.7 Corrigir cores, estados, datas e rótulos em `src/app/(tabs)/body.tsx` e `src/components/form-field.tsx`
    - Atualizar `STATUS_COLORS` em `src/constants/status-colors.ts` para `#B3261E` e `#1B5E20` (claro) e `#FF8A80` e `#81C784` (escuro) e usá-las em `MessageText` e no aviso de erro de carga, escolhendo o tema por `useColorScheme`.
    - Passar `color={colors.text}` aos `ActivityIndicator` fora de botões.
    - Exibir texto de erro em "Perfil" quando `profileStatus === 'error'` e em "Histórico" quando `historyStatus === 'error'`.
    - Usar `isoToBrDate` em `profileToForm` e no histórico, remover `formatIsoDate` e trocar os rótulos e placeholders de data para DD-MM-AAAA.
    - Renomear a TMB para "Taxa Metabólica Basal (TMB)" no resumo, com o apoio "kcal gastas em repouso/dia" e o valor em `kcal/dia`. No formulário, usar o rótulo "Taxa Metabólica Basal (TMB) (kcal/dia)" e o `hint` com o mesmo apoio.
    - Adicionar a prop opcional `hint` em `TextField`, sem mudar a renderização quando ausente.
    - Não alterar carga, validação, salvamento nem logout.
    - _Bug_Condition: isBugCondition com event IN ['body-rendered', 'date-displayed', 'bmr-displayed']_
    - _Expected_Behavior: Property 1 (2.3, 2.4, 2.5, 2.6) e 2.11, 2.12_
    - _Preservation: 3.2, 3.6, 3.9_
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.11, 2.12, 3.2, 3.6, 3.9_

  - [ ] 3.8 Verificar que os testes de exploração passam
    - **Property 1: Expected Behavior** - Aba Corpo abre e fica legível após o login
    - **IMPORTANTE**: reexecutar os mesmos testes da tarefa 1, sem escrever outros.
    - Acrescentar ao teste de contraste a verificação de `textSecondary` e `text` contra `backgroundElement` nos dois temas, com mínimo de 4,5.
    - Repetir o login no Expo Go nos temas claro e escuro e confirmar a aba Corpo sem tela preta e sem warning de `backBehavior`.
    - Forçar uma falha do Supabase e confirmar a linha de `console.error` no Metro.
    - Resultado esperado: os testes passam.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12_

  - [ ] 3.9 Verificar que os testes de preservação continuam passando
    - **Property 2: Preservation** - Comportamento fora da condição do defeito
    - **IMPORTANTE**: reexecutar os testes da tarefa 2, sem escrever outros.
    - Repetir as observações manuais da tarefa 2: guard de login, logout, estado inicial, sessão salva, abas, formulários e mensagem genérica em falhas.
    - Resultado esperado: tudo igual ao registrado antes da correção.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_

- [ ] 4. Checkpoint - Vitest, typecheck e lint
  - Rodar `npm test`, `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint` e reportar o resultado.
  - Rodar `npx @expo/agent-cli smoke --android` se houver dispositivo ou emulador.
  - Fluxo completo nos dois temas: abrir sem sessão, entrar, ver a aba Corpo, salvar perfil e medição com datas dd-mm-aaaa, sair, voltar ao login.
  - Perguntar ao usuário se houver dúvidas ou se a exploração indicar outra causa.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_

## Notes

- Bugfix tasks run in order and have no dependency graph.
- A hipótese da transição via `index` não está confirmada. A tarefa 1 a confirma em dispositivo. Se outra causa aparecer, atualizar `design.md` antes da tarefa 3.
- Arquivos novos fora da lista original: `src/constants/status-colors.ts` (e teste), `src/lib/supabase-error.ts` (e teste). Eles não importam React Native, para rodar no Vitest.
- O log de erro do Supabase só roda com `__DEV__` verdadeiro. O campo `details` pode conter valores da linha, e o APK de `preview` não deve gravá-los.
- Os ajustes 1 a 3 do pedido foram incluídos na spec `body-black-screen-fix`. A spec `01-auth-profile` é uma spec de feature e não foi alterada.
- Nenhuma tarefa executa `terraform`, `aws` ou comandos de deploy.
