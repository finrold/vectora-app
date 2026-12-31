# Bugfix Requirements Document

## Introduction

Depois de autenticar em `src/app/(auth)/login.tsx`, o app no Expo Go mostra uma tela preta em vez da aba Corpo (`src/app/(tabs)/body.tsx`). O problema afeta a transição de sessão no layout raiz, a configuração do layout das abas e a legibilidade da aba Corpo no tema escuro. O escopo da correção são três arquivos: `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx` e `src/app/(tabs)/body.tsx`.

## Bug Analysis

### Current Behavior (Defect)

Após o login com sucesso, a sessão muda no store e o guard `Stack.Protected` troca `(auth)` por `(tabs)`. O usuário vê uma tela preta em vez do conteúdo da aba Corpo. No tema escuro, mesmo quando a aba monta, partes dela ficam quase invisíveis.

1.1 WHEN o login conclui e a sessão passa a existir THEN the system exibe tela preta em vez da aba Corpo, porque a rota ativa `(auth)` deixa de ser permitida e o retorno depende apenas da rota `index` não protegida seguida de um `Redirect` para `/body`
1.2 WHEN o tema do dispositivo é escuro e a aba Corpo monta THEN the system renderiza fundo `#000000` com seções `#212225` e o tema de navegação `DarkTheme` com fundo próprio, sem um fundo de cena definido nas abas, o que deixa a tela inteira preta enquanto o conteúdo não aparece
1.3 WHEN a aba Corpo está carregando no tema escuro THEN the system exibe `ActivityIndicator` sem cor definida sobre fundo preto, quase invisível
1.4 WHEN a busca do perfil ou do histórico falha THEN the system renderiza as seções "Perfil" e "Histórico" vazias, sem texto explicativo
1.5 WHEN a aba Corpo exibe mensagem de erro ou de sucesso no tema escuro THEN the system usa `#C62828` e `#2E7D32` sobre `#212225`, com contraste de cerca de 2,8:1 e 3,1:1, abaixo do mínimo de 4,5:1

### Expected Behavior (Correct)

2.1 WHEN o login conclui e a sessão passa a existir THEN the system SHALL abrir diretamente a aba Corpo, sem tela preta e sem depender de um redirect intermediário pela rota `index`
2.2 WHEN o tema do dispositivo é claro ou escuro THEN the system SHALL aplicar a cor de fundo do tema do app ao navegador raiz e às cenas das abas, de modo que nenhuma área da tela fique preta por falta de fundo definido
2.3 WHEN a aba Corpo está carregando, em qualquer tema THEN the system SHALL exibir um indicador de carregamento com cor que contraste com o fundo da seção
2.4 WHEN a busca do perfil ou do histórico falha THEN the system SHALL exibir em cada seção afetada uma mensagem de erro legível, além do aviso geral com o botão "Tentar novamente"
2.5 WHEN a aba Corpo exibe mensagem de erro ou de sucesso, em qualquer tema THEN the system SHALL usar cores com contraste mínimo de 4,5:1 contra o fundo da seção
2.6 WHEN a aba Corpo é exibida em qualquer tema THEN the system SHALL usar texto principal, texto secundário, ícones e rótulos com contraste mínimo de 4,5:1 contra o fundo em que aparecem

### Unchanged Behavior (Regression Prevention)

3.1 WHEN não existe sessão THEN the system SHALL CONTINUE TO exibir a tela de login e impedir o acesso a `(tabs)`
3.2 WHEN o usuário toca em "Sair" na aba Corpo THEN the system SHALL CONTINUE TO encerrar a sessão e voltar à tela de login
3.3 WHEN o app inicia e o estado da sessão ainda é `loading` THEN the system SHALL CONTINUE TO exibir o indicador de carregamento do layout raiz com o fundo do tema
3.4 WHEN o app inicia com uma sessão já salva THEN the system SHALL CONTINUE TO abrir a aba Corpo
3.5 WHEN o usuário navega entre as abas Treino, Corrida, Comida e Corpo THEN the system SHALL CONTINUE TO exibir cada aba com título e ícone
3.6 WHEN o perfil e o histórico carregam com sucesso THEN the system SHALL CONTINUE TO exibir resumo, formulários, histórico e validações com o mesmo comportamento atual
3.7 WHEN o usuário abre `index` sem sessão THEN the system SHALL CONTINUE TO ser levado para `/login`
