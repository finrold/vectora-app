# Design Document

## Overview

Depois do login o app no Expo Go mostra uma tela preta em vez da aba Corpo. A correção atua em três arquivos: `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx` e `src/app/(tabs)/body.tsx`. Ela tem três frentes:

1. Tornar a transição de sessão determinística: o layout raiz passa a ter `(tabs)` como âncora, então o fallback do `Stack.Protected` leva direto às abas.
2. Definir fundo explícito para o navegador raiz e para as cenas das abas, a partir de `Colors` do app, em vez do fundo do `DarkTheme` padrão.
3. Tornar a aba Corpo legível nos dois temas: cor no `ActivityIndicator`, texto nos estados de erro e cores de erro e sucesso com contraste mínimo de 4,5:1.

Uma paleta pura de cores de status e uma função de contraste entram em um arquivo novo sem dependência de React Native (`src/constants/status-colors.ts`). Isso permite testá-las com Vitest. O arquivo novo é a única adição fora dos três arquivos pedidos.

A causa raiz da transição é uma hipótese baseada em código e na documentação do Expo Router, ainda não confirmada em dispositivo. A primeira tarefa do plano reproduz o defeito para confirmá-la antes da correção.

## Glossary

- **Bug_Condition (C)**: Condição que dispara o defeito: login concluído com a aba Corpo sendo aberta, ou aba Corpo exibida nos temas claro e escuro com os estados de carregamento, erro e sucesso.
- **Property (P)**: Comportamento esperado: aba Corpo visível e legível em qualquer tema, sem tela preta.
- **Preservation**: Comportamento existente que não pode mudar: guard de login, logout, carregamento inicial, formulários e validações.
- **Âncora**: Rota definida por `unstable_settings.anchor`. O Expo Router a usa como destino quando a tela ativa passa a ser protegida.
- **Cena (scene)**: Contêiner de cada aba dentro do `Tabs`. Seu fundo vem de `sceneStyle` ou do tema de navegação.
- **Contraste**: Razão de luminância relativa da WCAG 2.x entre texto e fundo. O mínimo adotado é 4,5:1.

## Bug Details

### Bug Condition

O defeito aparece em dois momentos. Na transição, `login.tsx` não navega: ele depende de a sessão mudar no store. O guard então remove `(auth)`, que era a rota ativa. Segundo a documentação do Expo Router, uma tela que passa a ser protegida enquanto está ativa leva o usuário à âncora ou à primeira tela disponível. No layout raiz a primeira tela é `index`, que monta e só então executa `Redirect` para `/body`. O fluxo depende de dois passos encadeados e não define fundo para o navegador.

Na renderização, o tema escuro usa `#000000` como fundo da tela, `#212225` nas seções, e o `DarkTheme` do React Navigation com fundo próprio nas cenas das abas. Os indicadores de carregamento não têm cor e os textos de erro e sucesso são fixos.

```
FUNCTION isBugCondition(input)
  INPUT: input = { event, colorScheme, bodyState }
  OUTPUT: boolean

  transitionBug := input.event = 'login-succeeded'
  renderBug := input.event = 'body-rendered' AND (
      input.bodyState.loading      AND NOT hasExplicitSpinnerColor
   OR input.bodyState.loadFailed   AND sectionRendersEmpty
   OR input.bodyState.statusText   AND contrast(statusColor(input.colorScheme), sectionBackground(input.colorScheme)) < 4.5
   OR sceneBackgroundNotDefined
  )
  RETURN transitionBug OR renderBug
END FUNCTION
```

### Examples

- Login com credenciais válidas no tema escuro: tela preta, sem aba Corpo.
- Aba Corpo no tema escuro durante o carregamento: spinner quase invisível sobre fundo preto.
- Falha ao carregar perfil: seção "Perfil" vazia, só o aviso geral no topo.
- Mensagem "Perfil salvo." no tema escuro: verde `#2E7D32` sobre `#212225`, contraste de cerca de 3,1:1.
- Mensagem de erro no tema escuro: vermelho `#C62828` sobre `#212225`, contraste de cerca de 2,8:1.

## Expected Behavior

### Expected Behavior Properties

Para qualquer entrada em que a condição do defeito vale, o código corrigido SHALL produzir o comportamento descrito em `bugfix.md` (2.1 a 2.6): abrir a aba Corpo direto após o login, aplicar fundo do tema ao navegador e às cenas, mostrar spinner e mensagens de erro legíveis e manter contraste mínimo de 4,5:1 em textos de status.

### Preservation Requirements

- Sem sessão, o login continua sendo a única rota acessível (3.1, 3.7).
- "Sair" continua encerrando a sessão e levando ao login (3.2).
- O estado `loading` do layout raiz continua exibindo o indicador com fundo do tema (3.3).
- Sessão salva continua abrindo a aba Corpo (3.4).
- As quatro abas continuam com título e ícone (3.5).
- Carregamento com sucesso continua exibindo resumo, formulários, histórico e validações iguais (3.6).

## Hypothesized Root Cause

1. **Transição dependente de `index`.** O layout raiz não define `unstable_settings.anchor`. Quando `(auth)` é removida, o navegador cai na primeira tela, `index`, e só depois o `Redirect` leva a `/body`. Se o `Redirect` roda antes de `(tabs)` estar registrada no mesmo ciclo, a navegação pode não acontecer e a tela fica vazia. Sem fundo definido no `Stack`, o resultado é preto.
2. **Fundo de cena não definido.** `(tabs)/_layout.tsx` define cor só para a barra de abas. A cena usa o fundo do `DarkTheme` do React Navigation, diferente de `Colors.dark.background`. Em `_layout.tsx` o `ThemeProvider` usa os temas padrão, sem as cores do app.
3. **Estados sem contraste ou sem texto em `body.tsx`.** `ActivityIndicator` sem `color`, seções "Perfil" e "Histórico" que retornam `null` em erro e `errorText`/`successText` com cores fixas de tema claro.

Hipóteses 2 e 3 vêm direto do código. A hipótese 1 será confirmada pela tarefa de exploração. Se a exploração mostrar outra causa, o design deve ser atualizado antes de implementar a correção.

## Correctness Properties

### Property 1: Fix Checking - Aba Corpo abre e fica legível após o login

_For any_ entrada em que `isBugCondition` vale, o código corrigido SHALL abrir a aba Corpo direto após a sessão ser criada, aplicar fundo do tema ao navegador raiz e às cenas das abas, exibir spinner com cor contrastante e texto de erro nas seções que falham, e usar cores de status com contraste mínimo de 4,5:1 contra o fundo da seção.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6**

### Property 2: Preservation - Comportamento fora da condição do defeito

_For any_ entrada em que `isBugCondition` não vale, o código corrigido SHALL produzir o mesmo resultado do código original: guard de login, logout, carregamento inicial, sessão salva, navegação entre abas e fluxos de formulário com sucesso.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

**File**: `src/app/_layout.tsx`

1. Exportar `unstable_settings = { anchor: '(tabs)' }`. Com sessão, a âncora existe. Sem sessão, a âncora é protegida e o fallback continua na primeira tela disponível, `index`, que redireciona a `/login`.
2. Criar temas de navegação derivados de `DarkTheme` e `DefaultTheme`, com `colors.background` e `colors.card` vindos de `Colors[theme].background`, `colors.text` de `Colors[theme].text` e `colors.border` de `Colors[theme].backgroundSelected`.
3. Aplicar `contentStyle: { backgroundColor: Colors[theme].background }` em `screenOptions` do `Stack`.
4. Manter `Stack.Protected`, o estado `loading` e a ordem das telas.

**File**: `src/app/(tabs)/_layout.tsx`

1. Manter `unstable_settings = { anchor: 'body' }`, que já aponta para uma rota existente.
2. Adicionar `sceneStyle: { backgroundColor: colors.background }` em `screenOptions`.
3. Adicionar `borderTopColor: colors.backgroundSelected` em `tabBarStyle`.
4. Manter cores de ícone e rótulo (`colors.text` e `colors.textSecondary`), que já têm contraste adequado nas duas paletas. A tarefa de verificação confirma os valores calculados.

**File**: `src/app/(tabs)/body.tsx`

1. Passar `color={colors.text}` a todo `ActivityIndicator` fora de botões. Nos botões, manter `colors.background`.
2. Obter a cor de erro e sucesso pelo tema ativo, a partir de `STATUS_COLORS` de `src/constants/status-colors.ts`, e aplicá-las em `MessageText` e no aviso de erro de carga.
3. Quando `profileStatus === 'error'`, exibir em "Perfil" um texto com `colors.textSecondary`. Quando `historyStatus === 'error'`, fazer o mesmo em "Histórico". Os textos indicam qual parte falhou e apontam para "Tentar novamente".
4. Manter lógica de carga, validação, salvamento e logout sem alterações.

**File (novo)**: `src/constants/status-colors.ts`

Exporta `STATUS_COLORS` com cores de erro e sucesso para `light` e `dark`, e `contrastRatio(foreground, background)` pela fórmula da WCAG 2.x. O arquivo não importa React Native.

| Tema | Erro | Sucesso | Fundo da seção | Contraste aproximado (erro/sucesso) |
| --- | --- | --- | --- | --- |
| light | `#B3261E` | `#1B5E20` | `#F0F0F3` | 5,7 / 6,9 |
| dark | `#FF8A80` | `#81C784` | `#212225` | 7,0 / 7,9 |

Os valores são calculados e a tarefa de teste os confirma.

## Testing Strategy

Os critérios tratam de renderização, navegação e cores. Por isso a estratégia usa testes de exemplo e verificação em dispositivo. Property-based testing e a etapa de prework não se aplicam à parte visual e de navegação.

### Fix Checking

- **Teste de exploração (falha no código original):** reproduzir no Expo Go, com tema escuro, o login e o resultado na aba Corpo. Registrar se a tela fica preta, qual rota está ativa e se `index` monta. Executar `npx @expo/agent-cli smoke --android` quando houver dispositivo.
- **Teste unitário (Vitest):** `contrastRatio` aplicado a `STATUS_COLORS` em cada tema contra `backgroundElement` (`#F0F0F3` e `#212225`) deve ser maior ou igual a 4,5. O mesmo vale para `textSecondary` (`#60646C` e `#B0B4BA`) e `text` (`#000000` e `#FFFFFF`) contra essas seções. Antes da correção, as cores `#C62828` e `#2E7D32` falham no tema escuro.
- **Verificação manual:** login nos temas claro e escuro leva à aba Corpo sem tela preta. Simular falha de rede mostra os textos de erro em "Perfil" e "Histórico".

### Preservation Checking

- **Observar no código original:** guard de login, logout, estado inicial `loading`, sessão salva, navegação entre abas e salvamento de perfil e medição.
- **Repetir após a correção:** os mesmos fluxos com o mesmo resultado.
- **Testes existentes:** `npm test` mantém `src/domain/*.test.ts` verdes. Nenhum arquivo de domínio muda.
- **Lint e tipos:** `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint` sem erros.

### Integration

- Fluxo completo: abrir o app sem sessão, entrar, ver a aba Corpo, sair, voltar ao login, nos dois temas.
