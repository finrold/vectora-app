# Implementation Plan

## Overview

O plano corrige a tela preta pós-login e a legibilidade da aba Corpo. A ordem é: reproduzir o defeito, registrar o comportamento a preservar, aplicar a correção nos três arquivos e rodar a regressão.

## Tasks

- [ ] 1. Escrever teste de exploração da condição do defeito
  - **Property 1: Bug Condition** - Aba Corpo ilegível ou ausente após o login
  - **CRITICAL**: este teste DEVE FALHAR no código original. Falhar confirma o defeito.
  - **NÃO corrija o código nem o teste quando ele falhar.**
  - Criar `src/constants/status-colors.test.ts` e `src/constants/status-colors.ts` com `contrastRatio` e `STATUS_COLORS` contendo as cores originais (`#C62828` e `#2E7D32`), para que o teste rode contra o estado atual.
  - Verificar que o contraste de erro e sucesso contra `#212225` (tema escuro) e `#F0F0F3` (tema claro) é no mínimo 4,5. No tema escuro o teste falha com cerca de 2,8 e 3,1.
  - Reproduzir no Expo Go, com tema escuro, o login e registrar: se a tela fica preta, qual rota está ativa e se `index` monta e redireciona. O registro confirma ou refuta a hipótese 1 do design.
  - Resultado esperado: o teste de contraste falha no tema escuro, e a observação em dispositivo indica a causa da tela preta.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [ ] 2. Escrever testes de preservação antes da correção
  - **Property 2: Preservation** - Comportamento fora da condição do defeito
  - **IMPORTANTE**: seguir a metodologia de observação primeiro.
  - Rodar `npm test` no código original e registrar que `src/domain/*.test.ts` passa.
  - Observar e anotar no código original: login sem sessão, estado inicial `loading`, abertura da aba Corpo com sessão salva, logout pelo botão "Sair", títulos e ícones das quatro abas, salvamento de perfil e de medição com sucesso.
  - Adicionar ao teste de `status-colors` uma verificação de preservação: `contrastRatio` devolve 21 para preto sobre branco e 1 para cores iguais.
  - Rodar os testes no código original. Resultado esperado: passam.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 3. Corrigir a tela preta pós-login e a legibilidade da aba Corpo

  - [ ] 3.1 Corrigir o layout raiz em `src/app/_layout.tsx`
    - Exportar `unstable_settings = { anchor: '(tabs)' }`.
    - Criar temas de navegação a partir de `DarkTheme` e `DefaultTheme` com `background`, `card`, `text` e `border` vindos de `Colors`.
    - Aplicar `contentStyle: { backgroundColor: Colors[theme].background }` no `Stack`.
    - Manter `Stack.Protected`, o estado `loading` e a ordem das telas.
    - Antes de editar, consultar `npx @expo/agent-cli docs:search "unstable_settings anchor"` para confirmar o comportamento da âncora no SDK 58.
    - _Bug_Condition: isBugCondition com event = 'login-succeeded'_
    - _Expected_Behavior: Property 1 (2.1, 2.2)_
    - _Preservation: 3.1, 3.3, 3.4, 3.7_
    - _Requirements: 2.1, 2.2, 3.1, 3.3, 3.4, 3.7_

  - [ ] 3.2 Corrigir o layout das abas em `src/app/(tabs)/_layout.tsx`
    - Adicionar `sceneStyle: { backgroundColor: colors.background }` em `screenOptions`.
    - Adicionar `borderTopColor: colors.backgroundSelected` em `tabBarStyle`.
    - Manter `unstable_settings = { anchor: 'body' }` e as quatro abas com título e ícone.
    - Confirmar nos docs do SDK 58 que `sceneStyle` é uma opção válida de `Tabs`.
    - _Bug_Condition: isBugCondition com sceneBackgroundNotDefined_
    - _Expected_Behavior: Property 1 (2.2, 2.6)_
    - _Preservation: 3.5_
    - _Requirements: 2.2, 2.6, 3.5_

  - [ ] 3.3 Corrigir cores e estados em `src/app/(tabs)/body.tsx`
    - Atualizar `STATUS_COLORS` em `src/constants/status-colors.ts` para `#B3261E` e `#1B5E20` (claro) e `#FF8A80` e `#81C784` (escuro).
    - Usar essas cores em `MessageText` e no aviso de erro de carga, escolhendo o tema por `useColorScheme`.
    - Passar `color={colors.text}` aos `ActivityIndicator` fora de botões.
    - Exibir texto de erro em "Perfil" quando `profileStatus === 'error'` e em "Histórico" quando `historyStatus === 'error'`.
    - Não alterar carga, validação, salvamento nem logout.
    - _Bug_Condition: isBugCondition com event = 'body-rendered'_
    - _Expected_Behavior: Property 1 (2.3, 2.4, 2.5, 2.6)_
    - _Preservation: 3.2, 3.6_
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 3.2, 3.6_

  - [ ] 3.4 Verificar que o teste de exploração passa
    - **Property 1: Expected Behavior** - Aba Corpo abre e fica legível após o login
    - **IMPORTANTE**: reexecutar o mesmo teste da tarefa 1, sem escrever outro.
    - Acrescentar ao teste a verificação de `textSecondary` e `text` contra `backgroundElement` nos dois temas, com contraste mínimo de 4,5.
    - Repetir o login no Expo Go nos temas claro e escuro e confirmar a aba Corpo sem tela preta.
    - Resultado esperado: o teste passa e o login leva à aba Corpo.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [ ] 3.5 Verificar que os testes de preservação continuam passando
    - **Property 2: Preservation** - Comportamento fora da condição do defeito
    - **IMPORTANTE**: reexecutar os testes da tarefa 2, sem escrever outros.
    - Repetir as observações manuais da tarefa 2: guard de login, logout, estado inicial, sessão salva, abas e formulários.
    - Resultado esperado: tudo igual ao registrado antes da correção.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 4. Checkpoint - Garantir que todos os testes passam
  - Rodar `npm test`, `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint`.
  - Rodar `npx @expo/agent-cli smoke --android` se houver dispositivo ou emulador.
  - Fluxo completo nos dois temas: abrir sem sessão, entrar, ver a aba Corpo, sair, voltar ao login.
  - Perguntar ao usuário se houver dúvidas ou se a exploração indicar outra causa.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

## Notes

- Bugfix tasks run in order and have no dependency graph.
- A hipótese da transição via `index` não está confirmada. A tarefa 1 a confirma em dispositivo. Se outra causa aparecer, atualizar `design.md` antes da tarefa 3.
- O arquivo `src/constants/status-colors.ts` e seu teste são a única adição fora dos três arquivos pedidos.
- Nenhuma tarefa executa `terraform`, `aws` ou comandos de deploy.
