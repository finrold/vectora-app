# Design Document

## Overview

Esta spec entrega a base do Vectora: cliente Supabase com sessão persistida, login por e-mail e senha, rotas protegidas, tabs com ícones `lucide-react-native`, funções puras de métricas e a tela Corpo (perfil e medições).

Decisões de design fechadas:

- **Rotas em `src/app/`.** Os caminhos citados no pedido (`app/(auth)/login.tsx` etc.) correspondem a `src/app/(auth)/login.tsx` etc.
- **Proteção de rotas com `Stack.Protected`** no layout raiz, guiada por um store Zustand de sessão. Não há redirecionamentos imperativos.
- **Tabs JavaScript (`Tabs` de `expo-router`)**, não `NativeTabs`. O `NativeTabs` do template só aceita imagens e SF Symbols, e os ícones precisam vir de `lucide-react-native`.
- **Sem cadastro no app.** As 2 contas são criadas no painel do Supabase.
- **Datas como texto `YYYY-MM-DD`** em campos de texto. Evita dependência nativa de date picker, que exigiria ajuste para Expo Go.
- **Números aceitam vírgula ou ponto** como separador decimal.
- **Validação de formulários e métricas em módulos puros** (`src/domain/`), com `today` injetado para testes determinísticos.
- **Sem estado offline nesta spec.** Perfil e medições são lidos e gravados direto no Supabase. Em falha de rede, o app mostra erro e preserva o que foi digitado.
- **Histórico completo.** São carregadas todas as medições do usuário (volume pequeno, 2 usuários), para que a média móvel das medições mais antigas exibidas use a janela inteira.
- **Testes:** `vitest` + `fast-check` apenas para `src/domain/`. Telas e integração com Supabase são validadas manualmente no Expo Go. Nenhum build EAS.

### Arquivos derivados do escopo

Além dos arquivos citados no pedido, a implementação precisa dos arquivos abaixo. Todos existem apenas para sustentar os itens 1 a 5 do escopo.

| Arquivo | Motivo |
| --- | --- |
| `src/lib/session-store.ts` | Store Zustand com a Session e o estado de carregamento (Req. 3). |
| `src/app/index.tsx` (substitui o template) | Rota `/` redireciona conforme a Session. Sem ela, `/` não tem rota. |
| `src/app/(auth)/_layout.tsx` | Stack sem header para a tela de login. |
| `src/app/(tabs)/_layout.tsx` | `Tabs` com ícones lucide e rota inicial Corpo. |
| `src/app/(tabs)/workout.tsx`, `running.tsx`, `nutrition.tsx` | Placeholders (Req. 4.4). |
| `src/components/placeholder-tab.tsx` | Componente único usado pelos 3 placeholders. |
| `src/domain/body-forms.ts` | Parse, `isValidIsoDate` e validação puros dos formulários de perfil e medição. |
| `vitest.config.ts` (raiz) | Configuração do Vitest, isolada de Expo/Metro/React Native. |

Arquivos do template removidos: `src/app/explore.tsx`. `src/components/app-tabs*.tsx` ficam sem uso e não são alterados.

## Architecture

```mermaid
flowchart TD
  Root["src/app/_layout.tsx<br/>Stack + Stack.Protected"] -->|session ausente| Auth["(auth)/login.tsx"]
  Root -->|session presente| Tabs["(tabs)/_layout.tsx<br/>Tabs lucide"]
  Root --> Index["index.tsx<br/>Redirect"]
  Tabs --> Workout["workout.tsx (placeholder)"]
  Tabs --> Running["running.tsx (placeholder)"]
  Tabs --> Nutrition["nutrition.tsx (placeholder)"]
  Tabs --> Body["body.tsx"]
  Store["lib/session-store.ts<br/>Zustand"] --> Root
  Store --> Index
  Auth --> Supa["lib/supabase.ts"]
  Body --> Supa
  Store --> Supa
  Body --> Forms["domain/body-forms.ts"]
  Body --> Metrics["domain/metrics.ts"]
  Supa --> AS["AsyncStorage"]
  Supa --> SB[("Supabase<br/>profiles / body_measurements")]
```

Fluxo de sessão:

1. O layout raiz chama `useSessionStore.init()` uma vez. O store lê `supabase.auth.getSession()` (local, via AsyncStorage) e assina `onAuthStateChange`.
2. Enquanto `status === 'loading'`, o layout raiz renderiza apenas um indicador de carregamento.
3. Com `status === 'ready'`, o layout renderiza `Stack.Protected guard={!!session}` para `(tabs)` e `Stack.Protected guard={!session}` para `(auth)`. Quando a Session muda, o Expo Router remove a rota protegida e abre a outra.
4. `index.tsx` redireciona para `/body` com Session e para `/login` sem Session, o que cobre a abertura do app em `/`.

## Components and Interfaces

### `src/lib/supabase.ts`

```ts
export const supabase: SupabaseClient; // createClient(url, anonKey, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })
```

- Lê `process.env.EXPO_PUBLIC_SUPABASE_URL` e `process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY`. Se alguma estiver ausente ou vazia, lança `Error("Variável de ambiente ausente: <NOME>")`.
- Registra um listener `AppState`: em `active` chama `supabase.auth.startAutoRefresh()`, nos demais estados chama `supabase.auth.stopAutoRefresh()`. Inicia com `startAutoRefresh()` se o estado atual for `active`.

### `src/lib/session-store.ts`

```ts
type SessionState = {
  status: 'loading' | 'ready';
  session: Session | null;
  init: () => () => void; // retorna função de unsubscribe
};
export const useSessionStore: UseBoundStore<StoreApi<SessionState>>;
```

`init` é idempotente por montagem: obtém a sessão inicial, define `status: 'ready'` e assina `onAuthStateChange` para atualizar `session`. Falha em `getSession` resulta em `session: null` e `status: 'ready'`.

### `src/app/_layout.tsx`

Mantém `ThemeProvider`, `SplashScreen.preventAutoHideAsync()` e `AnimatedSplashOverlay` do template. Troca `AppTabs` por `Stack` com `headerShown: false` e as duas `Stack.Protected` descritas acima, mais `Stack.Screen name="index"`.

### `src/app/index.tsx`

```tsx
// status === 'ready' garantido pelo layout raiz
<Redirect href={session ? '/body' : '/login'} />
```

### `src/app/(auth)/login.tsx`

Estado local: `email`, `password`, `loading`, `error`, `fieldErrors`.

Fluxo do botão "Entrar":

1. Se `email.trim()` ou `password` estiver vazio, define `fieldErrors` ("Campo obrigatório") e retorna sem chamar o Supabase.
2. Define `loading = true` e chama `supabase.auth.signInWithPassword({ email: email.trim(), password })`.
3. Em erro, mapeia:
   - `isAuthRetryableFetchError(error)` → "Sem conexão. Tente novamente" (mantém os valores digitados).
   - `error.code === 'invalid_credentials'` → "E-mail ou senha incorretos".
   - Qualquer outro erro → "Não foi possível entrar. Tente novamente".
4. Em sucesso, não navega. A mudança de Session no store ativa o guard e abre `(tabs)`.

### `src/app/(tabs)/_layout.tsx`

```tsx
<Tabs initialRouteName="body" screenOptions={{ tabBarActiveTintColor: colors.text, tabBarInactiveTintColor: colors.textSecondary, headerShown: false }}>
  Tabs.Screen workout   → title "Treino",  icon Dumbbell
  Tabs.Screen running   → title "Corrida", icon Footprints
  Tabs.Screen nutrition → title "Comida",  icon Utensils
  Tabs.Screen body      → title "Corpo",   icon Scale
</Tabs>
```

Ícones renderizados com `tabBarIcon: ({ color, size }) => <Icon color={color} size={size} />`. A cor ativa vs. inativa vem de `tabBarActiveTintColor` e `tabBarInactiveTintColor`, usando `useTheme()`.

### `src/components/placeholder-tab.tsx`

```ts
function PlaceholderTab(props: { title: string }): JSX.Element // título + "Em breve"
```

### `src/app/(tabs)/body.tsx`

Seções em um `ScrollView` (com `KeyboardAvoidingView`):

1. **Resumo:** IMC e TMB (da medição mais recente, quando há dados) e meta sugerida de proteína com botão "Usar sugestão".
2. **Perfil:** campos de nome, sexo (seletor M/F), data de nascimento, altura, Goal (seletor de 3 opções), meta de calorias e de proteína; botão "Salvar perfil".
3. **Nova medição:** data, peso, cintura, % gordura, massa magra, gordura visceral, TMB, fonte (seletor), observações; botão "Registrar medição".
4. **Histórico:** lista com data, peso, média móvel 7d e cintura. Estados de carregamento, vazio e erro com "Tentar novamente".
5. **Sair:** botão que chama `supabase.auth.signOut()`.

Carregamento (`load`): lê `userId` de `useSessionStore`, executa em paralelo:

- `supabase.from('profiles').select('*').eq('id', userId).maybeSingle()`
- `supabase.from('body_measurements').select('*').eq('user_id', userId).order('measured_at', { ascending: false }).order('created_at', { ascending: false })`

Se qualquer um falhar, exibe erro com "Tentar novamente" (que reexecuta `load`).

Gravação de perfil: `supabase.from('profiles').upsert(payload)` com `payload.id = userId`.
Inserção de medição: `supabase.from('body_measurements').insert({ ...payload, user_id: userId })`.

Valores derivados (calculados no render, sem estado próprio):

- `latest` = primeira medição do histórico (já ordenada).
- `bmi = bmi(latest.weight_kg, profile.height_cm)`.
- `bmr = bmr({ weightKg, heightCm, sex, birthDate, referenceDate: today })`.
- `suggestedProtein = suggestedProteinG(latest.weight_kg, goalSelecionado)`.
- `avgByDate = Map(movingAverage7d(all).map(p => [p.date, p.value]))`.

Exibição: IMC e média com 1 casa decimal, TMB em kcal inteiro, proteína em g inteiro.

### `src/domain/metrics.ts`

Sem imports de React ou UI.

```ts
export type Sex = 'M' | 'F';
export type Goal = 'recomposicao' | 'cutting' | 'bulking';
export type WeightEntry = { date: string; weightKg: number }; // date: YYYY-MM-DD
export type MovingAveragePoint = { date: string; value: number };

export const PROTEIN_G_PER_KG: Record<Goal, number>; // { recomposicao: 2.0, cutting: 2.2, bulking: 1.8 }

export function bmi(weightKg: number, heightCm: number): number | null;
export function ageInYears(birthDate: string, referenceDate: string): number | null;
export function bmr(input: {
  weightKg: number; heightCm: number;
  sex: Sex | null | undefined;
  birthDate: string | null | undefined;
  referenceDate: string;
}): number | null;
export function suggestedProteinG(weightKg: number, goal: Goal): number | null;
export function movingAverage7d(entries: readonly WeightEntry[]): MovingAveragePoint[];
```

Regras:

- Número válido = `Number.isFinite(x) && x > 0`.
- `bmi = weightKg / (heightCm / 100) ** 2`, sem arredondamento.
- `ageInYears` interpreta `YYYY-MM-DD` por componentes (sem `Date` e sem fuso). Retorna `null` se alguma data for inválida (inclusive dia inexistente, como `2021-02-30`) ou se `birthDate > referenceDate`. A idade é `anoRef − anoNasc`, menos 1 se o aniversário do ano de referência ainda não ocorreu.
- `bmr = 10·w + 6,25·h − 5·idade + (M ? 5 : −161)`, sem arredondamento. Retorna `null` se peso/altura inválidos, `sex` ausente ou idade `null`.
- `suggestedProteinG = Math.round(weightKg * PROTEIN_G_PER_KG[goal])`.
- `movingAverage7d`, em três etapas, sem mutar a entrada:
  1. Descarta entradas com `weightKg` inválido (`<= 0` ou não finito).
  2. Agrupa as entradas válidas por `date` (`YYYY-MM-DD`) e calcula a média diária de cada data, obtendo pontos diários ordenados por `date` crescente.
  3. Para cada ponto diário em `d`, calcula a média simples dos valores diários com data em `[d − 6, d]` (janela inclusiva de 7 dias corridos). O dia é convertido em número de dias desde a época via `Date.UTC(ano, mês − 1, dia) / 86_400_000`.

  O resultado tem exatamente um ponto por data distinta. Duas medições na mesma data pesam como uma só dentro da janela (média de médias diárias).

### `src/domain/body-forms.ts`

```ts
export function parseDecimal(text: string): number | null; // trim, "," → ".", vazio → null, não numérico → NaN → null

/**
 * Exige o formato /^\d{4}-\d{2}-\d{2}$/ e a existência real da data no calendário.
 * Cria `new Date(Date.UTC(ano, mês − 1, dia))` e compara getUTCFullYear/getUTCMonth/getUTCDate
 * com os componentes originais. Rejeita, por exemplo, 2026-02-31 e 2026-13-01.
 */
export function isValidIsoDate(value: string): boolean;

export type ProfileFormInput = {
  displayName: string; sex: Sex | null; birthDate: string; heightCm: string;
  goal: Goal; dailyKcalTarget: string; dailyProteinTargetG: string;
};
export type ProfilePayload = {
  display_name: string; sex: Sex | null; birth_date: string | null; height_cm: number | null;
  goal: Goal; daily_kcal_target: number | null; daily_protein_target_g: number | null;
};

export type MeasurementFormInput = {
  measuredAt: string; weightKg: string; waistCm: string; bodyFatPct: string;
  leanMassKg: string; visceralFat: string; bmrKcal: string;
  source: 'balanca' | 'bioimpedancia'; notes: string;
};
export type MeasurementPayload = {
  measured_at: string; weight_kg: number; waist_cm: number | null; body_fat_pct: number | null;
  lean_mass_kg: number | null; visceral_fat: number | null; bmr_kcal: number | null;
  source: 'balanca' | 'bioimpedancia'; notes: string | null;
};

export type ValidationResult<T, F extends string> =
  | { ok: true; value: T }
  | { ok: false; errors: Partial<Record<F, string>> };

export function validateProfileForm(input: ProfileFormInput, today: string): ValidationResult<ProfilePayload, keyof ProfileFormInput>;
export function validateMeasurementForm(input: MeasurementFormInput, today: string): ValidationResult<MeasurementPayload, keyof MeasurementFormInput>;
export function emptyMeasurementForm(today: string): MeasurementFormInput; // measuredAt = today, source = 'balanca'
```

Regras de perfil:

- `displayName.trim()` vazio → "Campo obrigatório".
- `heightCm` opcional. Se informada, precisa estar em `[100, 250]`, senão "Valor inválido".
- `birthDate` opcional. Se informada, `isValidIsoDate(birthDate)` deve ser `true` e `birthDate <= today`, senão "Valor inválido".
- `dailyKcalTarget` e `dailyProteinTargetG` opcionais. Se informadas, precisam ser inteiros `> 0`, senão "Valor inválido".
- Campo opcional em branco vira `null`. `displayName` é gravado com `trim()`.

Regras de medição:

- `isValidIsoDate(measuredAt)` deve ser `true` e `measuredAt <= today`, senão "Valor inválido".
- `weightKg` obrigatório em `[20, 400]`.
- `waistCm` opcional em `[30, 250]`. `bodyFatPct` opcional em `[1, 80]`.
- `leanMassKg`, `visceralFat` e `bmrKcal` opcionais, número `> 0`. `bmrKcal` deve ser inteiro (coluna `int`).
- Campo opcional em branco vira `null`. `notes` em branco vira `null`.
- Valores fora dos limites das colunas do schema (`numeric(5,2)`, `numeric(4,1)`) não ocorrem porque os intervalos acima ficam dentro deles. `visceralFat` é limitado a `< 1000` e arredondado a 1 casa decimal para caber em `numeric(4,1)`.

## Data Models

Reutiliza `profiles` e `body_measurements` de `src/db/schema.sql` sem alterações. RLS já isola por `auth.uid()`.

```ts
type ProfileRow = { id: string; display_name: string; sex: 'M' | 'F' | null; birth_date: string | null;
  height_cm: number | null; goal: Goal; daily_kcal_target: number | null;
  daily_protein_target_g: number | null; created_at: string };

type BodyMeasurementRow = { id: string; user_id: string; measured_at: string; weight_kg: number;
  waist_cm: number | null; body_fat_pct: number | null; lean_mass_kg: number | null;
  visceral_fat: number | null; bmr_kcal: number | null; source: 'balanca' | 'bioimpedancia';
  notes: string | null; created_at: string };
```

Os tipos ficam locais em `body.tsx`. O PostgREST retorna `numeric` como `number` em JSON, então não há conversão.

## Error Handling

| Situação | Comportamento |
| --- | --- |
| Variável `EXPO_PUBLIC_*` ausente | `supabase.ts` lança erro nomeando a variável; o app não inicia. |
| Login com campo vazio | Mensagem "Campo obrigatório" no campo; nenhuma chamada ao Supabase. |
| Credenciais inválidas | "E-mail ou senha incorretos". |
| Erro de rede no login | "Sem conexão. Tente novamente"; campos preservados. |
| Outro erro de login | "Não foi possível entrar. Tente novamente". |
| `getSession` falha na inicialização | Trata como sem Session e abre o login. |
| Validação de formulário | Mensagem por campo, sem chamada ao Supabase. |
| Falha ao salvar perfil ou inserir medição | Banner de erro; valores do formulário preservados. |
| Falha ao carregar perfil ou histórico | Mensagem de erro e "Tentar novamente". |
| Perfil inexistente (`maybeSingle` retorna `null`) | Formulário vazio com Goal `recomposicao`; não é erro. |
| Duplo toque em salvar ou registrar | Botão desabilitado enquanto a requisição está em andamento. |

## Testing Strategy

**Abordagem dupla:**

- **Testes de propriedade** (`vitest` + `fast-check`, mínimo 100 execuções por propriedade) para `src/domain/metrics.ts` e `src/domain/body-forms.ts`. Rodam em Node, sem Expo. Comando: `npx vitest --run`.

`vitest.config.ts` na raiz:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/domain/**/*.test.ts'],
  },
});
```

O `include` restringe a execução a `src/domain/`, então o Vitest não carrega Expo, Metro nem React Native. Os módulos de `src/domain/` não importam o alias `@/`; se precisarem de outro módulo do domínio, usam caminho relativo.
- **Testes manuais no Expo Go** (`npx expo start`, escanear o QR code) para telas, navegação, sessão e integração com o Supabase. Nenhum build EAS.

Cada teste de propriedade tem um comentário `// Feature: 01-auth-profile, Property N: <título>`.

### Roteiro manual (Expo Go)

| Cenário | Requisitos |
| --- | --- |
| Remover uma variável do `.env` e abrir o app: erro nomeia a variável. | 1.5 |
| Login com credenciais corretas abre a tab Corpo; fechar e reabrir o app mantém a sessão. | 1.1 a 1.4, 2.2, 2.7, 3.1 |
| Login com campos vazios, senha errada e modo avião exibem as mensagens esperadas. | 2.3 a 2.6 |
| Sem sessão, abrir `/body` leva ao login; com sessão, `/login` leva a Corpo. | 3.2, 3.3 |
| "Sair" volta ao login. | 3.4, 3.5 |
| Background e foreground do app mantêm a sessão válida após alguns minutos. | 1.6, 1.7 |
| Quatro tabs na ordem correta, ícones lucide, aba ativa destacada, placeholders "Em breve". | 4.1 a 4.5 |
| Salvar perfil novo, editar e reabrir; erros de validação por campo; falha de rede preserva valores. | 9.1 a 9.10 |
| IMC, TMB e proteína sugerida aparecem após a primeira medição; "Usar sugestão" preenche o campo sem salvar. | 9.11 a 9.13 |
| Registrar medição só com peso e outra com bioimpedância completa; histórico mostra média 7d. | 10.1 a 10.3, 10.10, 10.11, 11.1 a 11.3 |
| Estados de carregamento, vazio e erro com retry. | 11.4 a 11.7 |
| Entrar com a segunda conta e confirmar que os dados da primeira não aparecem (RLS). | 9.1, 11.1 |

## Correctness Properties

*Uma propriedade é uma característica que deve valer para todas as execuções válidas do sistema. Ela liga a especificação ao teste automatizado.*

### Property 1: IMC segue a fórmula e rejeita entradas inválidas

*For any* `weightKg` e `heightCm`, `bmi` retorna `weightKg / (heightCm / 100)²` sem arredondamento quando ambos são finitos e maiores que zero, e retorna `null` caso contrário.

**Validates: Requirements 5.1, 5.2, 5.3**

### Property 2: Idade em anos completos

*For any* par de datas válidas com `birthDate <= referenceDate`, `ageInYears` retorna o número de aniversários completos entre elas. *For any* data inválida ou `birthDate > referenceDate`, retorna `null`.

**Validates: Requirements 6.3, 6.6**

### Property 3: TMB de Mifflin-St Jeor

*For any* `weightKg`, `heightCm` válidos, `birthDate` válida e `sex` definido, `bmr` retorna `10·w + 6,25·h − 5·idade + 5` para `M` e `... − 161` para `F`. Para as mesmas entradas, `bmr(M) − bmr(F) = 166`. *For any* entrada com peso ou altura inválidos, `sex` ausente ou `birthDate` ausente, inválida ou futura, retorna `null`.

**Validates: Requirements 6.1, 6.2, 6.4, 6.5, 6.6**

### Property 4: Meta sugerida de proteína

*For any* `weightKg` finito e maior que zero e *for any* Goal, `suggestedProteinG` retorna `Math.round(weightKg × fator)` com fator 2,0 (`recomposicao`), 2,2 (`cutting`) ou 1,8 (`bulking`). *For any* `weightKg` inválido, retorna `null`.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**

### Property 5: Média móvel equivale ao modelo de referência

*For any* lista de entradas (válidas e inválidas), o valor de cada ponto de `movingAverage7d` em `d` é igual à média simples das médias diárias (uma por data distinta, calculada sobre os pesos válidos da data) com data em `[d − 6, d]`, calculada por uma implementação ingênua de referência. Entradas com `weightKg` inválido não afetam o resultado: o resultado é igual ao da lista filtrada. Duas medições na mesma data contribuem com uma única média diária.

**Validates: Requirements 8.3, 8.4, 8.7**

### Property 6: Estrutura da média móvel

*For any* lista de entradas, `movingAverage7d` retorna exatamente um ponto por `date` distinta entre as entradas válidas, em ordem crescente de `date`, e o resultado não depende da ordem de entrada. A lista de entrada permanece idêntica após a chamada. *For any* lista vazia, retorna lista vazia.

**Validates: Requirements 8.1, 8.2, 8.5, 8.6, 8.8**

### Property 7: Validação do formulário de perfil

*For any* `ProfileFormInput` e `today`, `validateProfileForm` retorna `ok: false` com erro no campo correspondente se, e somente se, o nome for vazio após `trim`, a altura informada estiver fora de `[100, 250]`, a data de nascimento informada não satisfizer `isValidIsoDate` ou for posterior a `today`, ou alguma meta informada não for inteiro maior que zero. Caso contrário retorna `ok: true`, com campos opcionais em branco mapeados para `null`.

**Validates: Requirements 9.5, 9.6, 9.7, 9.8**

### Property 8: Validação do formulário de medição

*For any* `MeasurementFormInput` e `today`, `validateMeasurementForm` retorna `ok: false` com erro no campo correspondente se, e somente se, o peso estiver vazio ou fora de `[20, 400]`, a cintura informada estiver fora de `[30, 250]`, o % de gordura informado estiver fora de `[1, 80]`, massa magra, gordura visceral ou TMB informados não forem números maiores que zero, ou a data da medição não satisfizer `isValidIsoDate` ou for posterior a `today`.

**Validates: Requirements 10.4, 10.5, 10.6, 10.7, 10.8**

### Property 9: Campos opcionais em branco viram null e decimais aceitam vírgula

*For any* `MeasurementFormInput` válido, cada campo opcional em branco (apenas espaços) resulta em `null` no payload, e cada campo preenchido resulta no número correspondente. *For any* número `n` formatado com ponto ou com vírgula, `parseDecimal` retorna o mesmo valor `n`.

**Validates: Requirements 10.9**

### Property 10: Validação de data real no calendário

*For any* string `s`, `isValidIsoDate(s)` retorna `true` se, e somente se, `s` tem o formato `YYYY-MM-DD` e existe no calendário gregoriano (por exemplo, `2024-02-29` é válida; `2026-02-29`, `2026-02-31` e `2026-13-01` não são). *For any* data real formatada como `YYYY-MM-DD`, `isValidIsoDate` retorna `true`.

**Validates: Requirements 9.7, 10.8**

### Mapeamento propriedade → teste

| Propriedade | Arquivo de teste | Geradores principais |
| --- | --- | --- |
| 1 a 4 | `src/domain/metrics.test.ts` | `fc.double` (válidos e inválidos, incluindo `NaN`, `Infinity`, `0`, negativos), datas via `fc.date` formatadas |
| 5, 6 | `src/domain/metrics.test.ts` | listas de `{ date, weightKg }` com datas em janela curta para forçar sobreposição |
| 7 a 10 | `src/domain/body-forms.test.ts` | strings numéricas dentro e fora dos limites, brancos, vírgula e ponto, datas reais via `fc.date` e strings `YYYY-MM-DD` arbitrárias (inclusive dias inexistentes) |

Os critérios de UI, navegação, sessão e integração com Supabase não têm teste de propriedade. São cobertos pelo roteiro manual acima.
