# Design Document

## Overview

Depois do login o app no Expo Go mostra uma tela preta em vez da aba Corpo. Esta spec corrige esse defeito e inclui três ajustes pedidos para a mesma tela. A correção tem quatro frentes:

1. **Tela preta e contraste.** A transição de sessão passa a ser determinística, com `(tabs)` como âncora do layout raiz. Navegador raiz e cenas das abas recebem o fundo do tema do app. A aba Corpo ganha spinner com cor, texto nos estados de erro e cores de erro e sucesso com contraste mínimo de 4,5:1.
2. **Diagnóstico do Supabase.** Um helper registra `code`, `message`, `details` e `hint` com `console.error` antes de relançar o mesmo erro, no carregamento e na gravação.
3. **Warning do Metro.** O componente `Tabs` recebe `backBehavior="initialRoute"`.
4. **Padrão brasileiro.** Datas na UI usam dd-mm-aaaa, com conversão pura de e para AAAA-MM-DD, e a TMB passa a se chamar "Taxa Metabólica Basal (TMB)" com texto de apoio e unidade "kcal/dia".

Decisões principais:

- O banco, os payloads e `src/domain/metrics.ts` continuam em AAAA-MM-DD. Só a borda da UI muda, por meio de `brDateToIso` e `isoToBrDate` em `src/domain/body-forms.ts`.
- A data `today` passada aos validadores continua em AAAA-MM-DD. `emptyMeasurementForm` converte esse valor para dd-mm-aaaa.
- O helper de erro e a paleta de status ficam em arquivos novos sem dependência de React Native, para serem testáveis com Vitest: `src/lib/supabase-error.ts` e `src/constants/status-colors.ts`.
- O log de erro do Supabase só roda quando `__DEV__` é verdadeiro. O objeto `details` do Postgres pode conter valores da linha com dados de saúde, e builds de produção não devem gravá-los em logcat.
- A causa da tela preta é uma hipótese baseada em código e na documentação do Expo Router, ainda não confirmada em dispositivo. A primeira tarefa reproduz o defeito antes da correção.

## Glossary

- **Bug_Condition (C)**: Condição que dispara o defeito: login concluído com a aba Corpo sendo aberta, aba Corpo exibida nos estados de carregamento, erro e sucesso, falha do Supabase, datas exibidas ou digitadas, ou rótulo da TMB exibido.
- **Property (P)**: Comportamento esperado descrito em `bugfix.md` (2.1 a 2.12).
- **Preservation**: Comportamento existente que não pode mudar (3.1 a 3.10).
- **Âncora**: Rota definida por `unstable_settings.anchor`. O Expo Router a usa como destino quando a tela ativa passa a ser protegida.
- **Cena (scene)**: Contêiner de cada aba dentro do `Tabs`. Seu fundo vem de `sceneStyle` ou do tema de navegação.
- **Contraste**: Razão de luminância relativa da WCAG 2.x. O mínimo adotado é 4,5:1.
- **Data BR**: Texto no formato dd-mm-aaaa, por exemplo `31-05-1990`.
- **Data ISO**: Texto no formato AAAA-MM-DD, por exemplo `1990-05-31`.

## Bug Details

### Bug Condition

**Transição e renderização.** `login.tsx` não navega: ele depende de a sessão mudar no store. O guard remove `(auth)`, que era a rota ativa. Segundo a documentação do Expo Router, uma tela que passa a ser protegida enquanto está ativa leva o usuário à âncora ou à primeira tela disponível. No layout raiz a primeira tela é `index`, que monta e só então executa `Redirect` para `/body`. O tema escuro usa `#000000` na tela, `#212225` nas seções e o `DarkTheme` padrão nas cenas das abas. Os spinners não têm cor e os textos de erro e sucesso são fixos.

**Diagnóstico.** `body-repository.ts` lança o erro do Supabase sem registrá-lo. A tela captura e mostra só a mensagem genérica.

**Datas e TMB.** Os formulários usam AAAA-MM-DD, o histórico usa dd/mm/aaaa e a TMB aparece como "TMB" e "TMB (kcal)".

```
FUNCTION isBugCondition(input)
  INPUT: input = { event, colorScheme, bodyState, error, dateText, label }
  OUTPUT: boolean

  transitionBug := input.event = 'login-succeeded'
  renderBug := input.event = 'body-rendered' AND (
      input.bodyState.loading      AND NOT hasExplicitSpinnerColor
   OR input.bodyState.loadFailed   AND sectionRendersEmpty
   OR input.bodyState.statusText   AND contrast(statusColor(input.colorScheme), sectionBackground(input.colorScheme)) < 4.5
   OR sceneBackgroundNotDefined
  )
  diagnosticBug := input.event = 'supabase-failed' AND NOT errorFieldsLogged(input.error)
  tabsBug := input.event = 'tabs-mounted' AND backBehavior <> 'initialRoute'
  dateBug := input.event IN ['date-typed', 'date-displayed'] AND input.dateText NOT IN formatDDMMYYYY
  labelBug := input.event = 'bmr-displayed' AND input.label <> 'Taxa Metabólica Basal (TMB)'
  RETURN transitionBug OR renderBug OR diagnosticBug OR tabsBug OR dateBug OR labelBug
END FUNCTION
```

### Examples

- Login com credenciais válidas no tema escuro: tela preta, sem aba Corpo.
- Aba Corpo no tema escuro durante o carregamento: spinner quase invisível sobre fundo preto.
- Falha ao carregar perfil: seção "Perfil" vazia, só o aviso geral no topo.
- Mensagem "Perfil salvo." no tema escuro: verde `#2E7D32` sobre `#212225`, contraste de cerca de 3,1:1.
- Registrar medição com erro do Postgres: a tela mostra "Não foi possível registrar a medição" e o Metro não mostra o `code` do erro.
- Digitar `31-05-1990` no perfil: hoje retorna "Valor inválido". Digitar `1990-05-31` é aceito.
- Histórico de uma medição de `2026-12-31`: hoje mostra `31/12/2026`. O esperado é `31-12-2026`.
- Resumo: hoje mostra "TMB" e `1700 kcal`. O esperado é "Taxa Metabólica Basal (TMB)", o apoio "kcal gastas em repouso/dia" e `1700 kcal/dia`.

## Expected Behavior

### Expected Behavior Properties

Para qualquer entrada em que a condição do defeito vale, o código corrigido SHALL produzir o comportamento de `bugfix.md` (2.1 a 2.12). Ver as propriedades 1, 3, 4 e 5.

### Preservation Requirements

- Sem sessão, o login continua sendo a única rota acessível (3.1, 3.7).
- "Sair" continua encerrando a sessão (3.2).
- O estado `loading` do layout raiz continua exibindo o indicador com fundo do tema (3.3).
- Sessão salva continua abrindo a aba Corpo (3.4).
- As quatro abas continuam com título e ícone (3.5).
- Carregamento com sucesso continua exibindo resumo, formulários e histórico (3.6).
- Falha do Supabase continua mostrando a mensagem genérica, mantendo os valores digitados e propagando o mesmo erro (3.8).
- Banco, payloads e `metrics.ts` continuam em AAAA-MM-DD (3.9).
- Faixas numéricas, vírgula ou ponto e campos opcionais em branco continuam iguais (3.10).

## Hypothesized Root Cause

1. **Transição dependente de `index`.** O layout raiz não define `unstable_settings.anchor`. Quando `(auth)` é removida, o navegador cai em `index`, e só depois o `Redirect` leva a `/body`. Se o `Redirect` roda antes de `(tabs)` estar registrada no mesmo ciclo, a navegação pode não acontecer e a tela fica vazia. Sem fundo definido no `Stack`, o resultado é preto.
2. **Fundo de cena não definido.** `(tabs)/_layout.tsx` define cor só para a barra de abas. A cena usa o fundo do `DarkTheme`, diferente de `Colors.dark.background`.
3. **Estados sem contraste ou sem texto em `body.tsx`.** `ActivityIndicator` sem `color`, seções que retornam `null` em erro e `errorText` e `successText` com cores fixas de tema claro.
4. **Erros sem log.** `body-repository.ts` faz `throw error` direto, e `body.tsx` descarta o erro em `attempt` e nos `catch`.
5. **Warning de `backBehavior`.** O `Tabs` usa o padrão `firstRoute` com âncora `body`, que não é a primeira rota declarada.
6. **Formato de data técnico.** `validateProfileForm` e `validateMeasurementForm` comparam e validam direto com `isValidIsoDate`, e a UI nunca converte.

As hipóteses 2 a 6 vêm direto do código. A hipótese 1 será confirmada pela tarefa de exploração. Se a exploração mostrar outra causa, este design deve ser atualizado antes da correção.

## Correctness Properties

### Property 1: Fix Checking - Aba Corpo abre e fica legível após o login

_For any_ entrada em que `isBugCondition` vale por `transitionBug` ou `renderBug`, o código corrigido SHALL abrir a aba Corpo direto após a sessão ser criada, aplicar fundo do tema ao navegador raiz e às cenas, exibir spinner com cor contrastante e texto de erro nas seções que falham, e usar cores de status, texto principal e texto secundário com contraste mínimo de 4,5:1 contra o fundo da seção, em cada tema.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6**

### Property 2: Preservation - Comportamento fora da condição do defeito

_For any_ entrada em que `isBugCondition` não vale, o código corrigido SHALL produzir o mesmo resultado do código original: guard de login, logout, carregamento inicial, sessão salva, navegação entre abas, formulários com sucesso, faixas numéricas e campos opcionais.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9, 3.10**

### Property 3: Round trip entre data ISO e data BR

_For any_ data real do calendário entre 1900 e 2100, `brDateToIso(isoToBrDate(d))` SHALL ser igual a `d`, e `isoToBrDate(d)` SHALL ter o formato dd-mm-aaaa. _For any_ texto `t` que `brDateToIso` aceita, `isoToBrDate(brDateToIso(t))` SHALL ser igual a `t`.

**Validates: Requirements 2.9, 2.11**

### Property 4: Validação de datas no formato dd-mm-aaaa

_For any_ texto `t`, `brDateToIso(t)` SHALL ser diferente de `null` se, e somente se, `t` (sem espaços nas pontas) tem o formato dd-mm-aaaa e representa uma data real do calendário. _For any_ entrada dos formulários de perfil e de medição, o campo de data SHALL receber erro "Valor inválido" se, e somente se, a data BR não existe, está fora do formato, ou é posterior a `today` (ISO). Quando a entrada é válida, `birth_date` e `measured_at` do payload SHALL estar em AAAA-MM-DD.

**Validates: Requirements 2.9, 2.10, 3.9, 3.10**

### Property 5: Diagnóstico de erros do Supabase

_For any_ erro com `message` e os campos opcionais `code`, `details` e `hint` presentes ou ausentes, `throwSupabaseError(context, error)` SHALL chamar `console.error` uma vez com o contexto e os quatro campos, e SHALL lançar o mesmo objeto de erro recebido.

**Validates: Requirements 2.7, 3.8**

## Fix Implementation

### Changes Required

**File**: `src/app/_layout.tsx`

1. Exportar `unstable_settings = { anchor: '(tabs)' }`. Com sessão, a âncora existe. Sem sessão, ela é protegida e o fallback continua na primeira tela disponível, `index`, que redireciona a `/login`.
2. Criar temas de navegação derivados de `DarkTheme` e `DefaultTheme`, com `background` e `card` de `Colors[theme].background`, `text` de `Colors[theme].text` e `border` de `Colors[theme].backgroundSelected`.
3. Aplicar `contentStyle: { backgroundColor: Colors[theme].background }` em `screenOptions` do `Stack`.
4. Manter `Stack.Protected`, o estado `loading` e a ordem das telas.

**File**: `src/app/(tabs)/_layout.tsx`

1. Adicionar `backBehavior="initialRoute"` no `<Tabs>`.
2. Adicionar `sceneStyle: { backgroundColor: colors.background }` em `screenOptions` e `borderTopColor: colors.backgroundSelected` em `tabBarStyle`.
3. Manter `unstable_settings = { anchor: 'body' }`, as quatro abas, títulos e ícones.

**File (novo)**: `src/constants/status-colors.ts`

Exporta `STATUS_COLORS` com cores de erro e sucesso por tema e `contrastRatio(foreground, background)` pela fórmula da WCAG 2.x. Não importa React Native.

| Tema | Erro | Sucesso | Fundo da seção | Contraste aproximado (erro/sucesso) |
| --- | --- | --- | --- | --- |
| light | `#B3261E` | `#1B5E20` | `#F0F0F3` | 5,7 / 6,9 |
| dark | `#FF8A80` | `#81C784` | `#212225` | 7,0 / 7,9 |

**File (novo)**: `src/lib/supabase-error.ts`

Exporta `throwSupabaseError(context: string, error: SupabaseErrorLike): never`, onde `SupabaseErrorLike` é `{ code?: string; message: string; details?: string | null; hint?: string | null }`. Quando `__DEV__` é verdadeiro, chama `console.error` com o contexto e os quatro campos. Depois lança o mesmo objeto. Não importa React Native nem `@supabase/supabase-js`.

**File**: `src/lib/body-repository.ts`

Trocar cada `throw error` por `throwSupabaseError('<função>', error)` em `fetchProfile`, `upsertProfile`, `fetchMeasurements` e `insertMeasurement`. Os contextos nomeiam a tabela, por exemplo `profiles.select` e `body_measurements.insert`.

**File**: `src/domain/body-forms.ts`

1. Adicionar `brDateToIso(text: string): string | null`. Remove espaços das pontas, exige `^\d{2}-\d{2}-\d{4}$`, monta AAAA-MM-DD e devolve o valor só se `isValidIsoDate` aceitar.
2. Adicionar `isoToBrDate(iso: string): string`. Para data ISO válida, devolve dd-mm-aaaa. Para qualquer outro texto, devolve o texto original.
3. `validateProfileForm` e `validateMeasurementForm` passam a converter `birthDate` e `measuredAt` com `brDateToIso`, comparam o resultado ISO com `today` (ISO) e gravam a data ISO no payload. Erros e mensagens seguem iguais.
4. `emptyMeasurementForm(today)` devolve `measuredAt: isoToBrDate(today)`.
5. Manter `isValidIsoDate` e `parseDecimal` sem mudanças.

**File**: `src/domain/body-forms.test.ts`

Atualizar os geradores e as referências para datas BR nos campos de formulário e adicionar as propriedades 3 e 4. Manter as propriedades existentes de números, opcionais e `isValidIsoDate`.

**File**: `src/components/form-field.tsx`

Adicionar a prop opcional `hint?: string`, exibida abaixo do rótulo com `colors.textSecondary`. Sem `hint`, a renderização não muda.

**File**: `src/app/(tabs)/body.tsx`

1. Passar `color={colors.text}` a todo `ActivityIndicator` fora de botões. Nos botões, manter `colors.background`.
2. Obter cores de erro e sucesso de `STATUS_COLORS` pelo tema ativo e aplicá-las em `MessageText` e no aviso de erro de carga.
3. Exibir texto de erro em "Perfil" quando `profileStatus === 'error'` e em "Histórico" quando `historyStatus === 'error'`.
4. Datas: `profileToForm` usa `isoToBrDate(profile.birth_date)`. O histórico usa `isoToBrDate` no lugar de `formatIsoDate`, que é removida. Os rótulos viram "Data de nascimento (DD-MM-AAAA)" e "Data (DD-MM-AAAA)", com placeholders em dd-mm-aaaa.
5. TMB: no resumo, o rótulo vira "Taxa Metabólica Basal (TMB)", com o texto de apoio "kcal gastas em repouso/dia" e o valor `N kcal/dia`. No formulário da medição, o campo usa o rótulo "Taxa Metabólica Basal (TMB) (kcal/dia)" e `hint="kcal gastas em repouso/dia"`.
6. Manter lógica de carga, validação, salvamento e logout.

## Testing Strategy

Biblioteca de propriedades: `fast-check`, já instalada, com Vitest e no mínimo 100 iterações por propriedade. O projeto não tem harness de renderização de componentes. Por isso as partes de navegação e renderização usam verificação em dispositivo.

Roteamento dos critérios pelo prework:

| Critérios | Classe | Teste |
| --- | --- | --- |
| 2.1, 2.2, 2.3, 2.4, 2.8 | Integração e visual | Verificação no Expo Go e `smoke` |
| 2.5, 2.6 | Exemplo | Vitest sobre `contrastRatio` e as paletas |
| 2.7, 3.8 | Propriedade | Propriedade 5 |
| 2.9, 2.10, 2.11 | Propriedade | Propriedades 3 e 4 |
| 2.12 | Exemplo | Revisão visual dos rótulos |
| 3.1 a 3.5, 3.7 | Integração | Fluxo manual nos dois temas |
| 3.6, 3.9, 3.10 | Propriedade | Suíte existente de `body-forms.test.ts` e `metrics.test.ts` |

### Fix Checking

- **Exploração (falha no código original):** o teste de contraste falha no tema escuro com `#C62828` e `#2E7D32`. O teste de data falha porque `validateMeasurementForm` rejeita `31-12-2025`. A reprodução no Expo Go registra a rota ativa e se `index` monta após o login.
- **Propriedade 3 e 4:** geradores com datas reais entre 1900 e 2100, datas inexistentes como `31-02-2026`, formatos errados como `2026-02-01` e `1/1/2000`, e texto arbitrário.
- **Propriedade 5:** erros gerados com `code`, `details` e `hint` presentes ou ausentes. Define-se `globalThis.__DEV__ = true` e espia-se `console.error`.
- **Exemplos:** contraste mínimo de 4,5 para erro, sucesso, `text` e `textSecondary` contra `backgroundElement` nos dois temas.

### Preservation Checking

- Rodar a suíte existente no código original e registrar que passa.
- Repetir após a correção, com as datas dos formulários nos geradores em formato BR.
- Repetir no dispositivo: guard de login, logout, estado inicial, sessão salva, abas e formulários.
- `npx @expo/agent-cli typecheck` e `npx @expo/agent-cli lint` sem erros.

### Integration

- Fluxo completo nos dois temas: abrir sem sessão, entrar, ver a aba Corpo sem warning de `backBehavior` no Metro, salvar perfil e medição com datas dd-mm-aaaa, sair e voltar ao login.
- Forçar uma falha (por exemplo, sem rede ou com coluna inexistente) e conferir no Metro a linha de `console.error` com `code`, `message`, `details` e `hint`.
