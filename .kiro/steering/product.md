# Vectora — Product Guidelines

App mobile Android (APK) focado em recomposição corporal híbrida:
treino de força, corrida, alimentação e evolução corporal (peso, altura, cintura e bioimpedância).

## Escopo atual (MVP)
- Uso inicial para 2 usuários (casal), com dados isolados por `user_id` e estrutura preparada para evoluir como produto.
- Fluxo offline-first na academia (registro rápido com uma mão só, timer de descanso e vibração).
- Regras determinísticas em `src/domain/` (sem dependência de IA em runtime no MVP):
  - Dupla progressão de carga (bater teto da faixa de reps -> sugerir aumento de carga).
  - Troca rápida de exercício por `muscle_group` + `movement_pattern`.
  - Alerta de fadiga: treino pesado de inferior nas últimas 24h sugere corrida em Zona 2.
  - Bônus calórico dinâmico em dias de corrida.