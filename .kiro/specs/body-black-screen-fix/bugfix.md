# Bugfix Requirements Document

## Introduction

Depois de autenticar em `src/app/(auth)/login.tsx`, o app no Expo Go mostra uma tela preta em vez da aba Corpo (`src/app/(tabs)/body.tsx`). O problema afeta a transição de sessão no layout raiz, a configuração do layout das abas e a legibilidade da aba Corpo no tema escuro.

Esta spec também inclui três ajustes pedidos para a mesma tela: diagnóstico do erro do Supabase ao registrar medição, o warning de `backBehavior` no Metro e o padrão brasileiro de datas (dd-mm-aaaa) e de rótulo da TMB.

Arquivos afetados: `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/body.tsx`, `src/lib/body-repository.ts`, `src/domain/body-forms.ts`, `src/domain/body-forms.test.ts` e `src/components/form-field.tsx`.

## Bug Analysis

### Current Behavior (Defect)

Após o login com sucesso, a sessão muda no store e o guard `Stack.Protected` troca `(auth)` por `(tabs)`. O usuário vê uma tela preta em vez do conteúdo da aba Corpo. No tema escuro, mesmo quando a aba monta, partes dela ficam quase invisíveis. Falhas do Supabase não deixam rastro no terminal, as datas seguem o formato técnico e a TMB aparece só pela sigla.

1.1 WHEN o login conclui e a sessão passa a existir THEN the system exibe tela preta em vez da aba Corpo, porque a rota ativa `(auth)` deixa de ser permitida e o retorno depende apenas da rota `index` não protegida seguida de um `Redirect` para `/body`
1.2 WHEN o tema do dispositivo é escuro e a aba Corpo monta THEN the system renderiza fundo `#000000` com seções `#212225` e o tema de navegação `DarkTheme` com fundo próprio, sem um fundo de cena definido nas abas, o que deixa a tela inteira preta enquanto o conteúdo não aparece
1.3 WHEN a aba Corpo está carregando no tema escuro THEN the system exibe `ActivityIndicator` sem cor definida sobre fundo preto, quase invisível
1.4 WHEN a busca do perfil ou do histórico falha THEN the system renderiza as seções "Perfil" e "Histórico" vazias, sem texto explicativo
1.5 WHEN a aba Corpo exibe mensagem de erro ou de sucesso no tema escuro THEN the system usa `#C62828` e `#2E7D32` sobre `#212225`, com contraste de cerca de 2,8:1 e 3,1:1, abaixo do mínimo de 4,5:1
1.6 WHEN uma chamada ao Supabase falha ao carregar `profiles` ou `body_measurements`, ou ao gravar com upsert ou insert THEN the system lança o erro sem registrá-lo, e a tela mostra só a mensagem genérica, sem `code`, `message`, `details` e `hint` no terminal do Metro
1.7 WHEN o componente `Tabs` monta com a âncora `body` THEN the system emite um warning no Metro porque o `backBehavior` padrão `firstRoute` diverge da âncora
1.8 WHEN o usuário digita ou vê uma data de nascimento ou de medição THEN the system exige o formato AAAA-MM-DD nos formulários e mostra dd/mm/aaaa no histórico, diferente do padrão brasileiro dd-mm-aaaa
1.9 WHEN a tela Corpo exibe a taxa metabólica basal THEN the system usa o rótulo "TMB", com unidade "kcal" e sem explicação do que o valor representa

### Expected Behavior (Correct)

2.1 WHEN o login conclui e a sessão passa a existir THEN the system SHALL abrir diretamente a aba Corpo, sem tela preta e sem depender de um redirect intermediário pela rota `index`
2.2 WHEN o tema do dispositivo é claro ou escuro THEN the system SHALL aplicar a cor de fundo do tema do app ao navegador raiz e às cenas das abas, de modo que nenhuma área da tela fique preta por falta de fundo definido
2.3 WHEN a aba Corpo está carregando, em qualquer tema THEN the system SHALL exibir um indicador de carregamento com cor que contraste com o fundo da seção
2.4 WHEN a busca do perfil ou do histórico falha THEN the system SHALL exibir em cada seção afetada uma mensagem de erro legível, além do aviso geral com o botão "Tentar novamente"
2.5 WHEN a aba Corpo exibe mensagem de erro ou de sucesso, em qualquer tema THEN the system SHALL usar cores com contraste mínimo de 4,5:1 contra o fundo da seção
2.6 WHEN a aba Corpo é exibida em qualquer tema THEN the system SHALL usar texto principal, texto secundário, ícones e rótulos com contraste mínimo de 4,5:1 contra o fundo em que aparecem
2.7 WHEN uma chamada ao Supabase falha no carregamento de `profiles` ou `body_measurements`, ou no upsert ou insert THEN the system SHALL registrar com `console.error` o contexto da operação e os campos `code`, `message`, `details` e `hint` do erro antes de lançar o mesmo erro
2.8 WHEN o componente `Tabs` monta THEN the system SHALL usar `backBehavior="initialRoute"`, sem o warning de âncora no Metro
2.9 WHEN o usuário preenche uma data de nascimento ou de medição THEN the system SHALL aceitar o formato dd-mm-aaaa e converter para AAAA-MM-DD antes de montar o payload enviado ao Supabase
2.10 IF a data digitada não existe no calendário, não segue o formato dd-mm-aaaa, ou é posterior a hoje THEN the system SHALL rejeitar o campo com a mensagem "Valor inválido"
2.11 WHEN a aba Corpo exibe uma data salva, no formulário de perfil ou no histórico THEN the system SHALL converter de AAAA-MM-DD para dd-mm-aaaa antes de exibir
2.12 WHEN a tela Corpo exibe a taxa metabólica basal, no resumo ou no formulário de medição THEN the system SHALL usar o rótulo "Taxa Metabólica Basal (TMB)", o texto de apoio "kcal gastas em repouso/dia" e a unidade "kcal/dia"

### Unchanged Behavior (Regression Prevention)

3.1 WHEN não existe sessão THEN the system SHALL CONTINUE TO exibir a tela de login e impedir o acesso a `(tabs)`
3.2 WHEN o usuário toca em "Sair" na aba Corpo THEN the system SHALL CONTINUE TO encerrar a sessão e voltar à tela de login
3.3 WHEN o app inicia e o estado da sessão ainda é `loading` THEN the system SHALL CONTINUE TO exibir o indicador de carregamento do layout raiz com o fundo do tema
3.4 WHEN o app inicia com uma sessão já salva THEN the system SHALL CONTINUE TO abrir a aba Corpo
3.5 WHEN o usuário navega entre as abas Treino, Corrida, Comida e Corpo THEN the system SHALL CONTINUE TO exibir cada aba com título e ícone
3.6 WHEN o perfil e o histórico carregam com sucesso THEN the system SHALL CONTINUE TO exibir resumo, formulários, histórico e validações com o mesmo comportamento atual
3.7 WHEN o usuário abre `index` sem sessão THEN the system SHALL CONTINUE TO ser levado para `/login`
3.8 WHEN uma chamada ao Supabase falha THEN the system SHALL CONTINUE TO mostrar a mensagem genérica na tela, manter os valores digitados e propagar o mesmo erro a quem chamou
3.9 WHEN uma data válida é gravada ou lida THEN the system SHALL CONTINUE TO usar AAAA-MM-DD no banco, nos payloads e nos cálculos de `src/domain/metrics.ts`
3.10 WHEN campos numéricos ou opcionais são validados THEN the system SHALL CONTINUE TO aplicar as mesmas faixas, a aceitação de vírgula ou ponto e a conversão de campos em branco para `null`
