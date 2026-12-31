# Vectora — Tech Stack & Conventions

- Framework: Expo (React Native) + Expo Router + TypeScript (strict).
- Estado / Persistência local: Zustand + `expo-sqlite` / AsyncStorage.
- Backend / Auth: Supabase (PostgreSQL + Auth com RLS por `user_id`).
- Build: EAS Build (`preview` profile gerando APK).
- Ícones: `lucide-react-native`.

## Convenções
- Toda lógica de negócio pura (TMB, média móvel, 1RM, dupla progressão, substituição de exercícios e fadiga) fica em `src/domain/` sem imports de React/UI.
- Não adicionar bibliotecas nativas que exijam eject/bare workflow sem necessidade.
- Manter telas enxutas e componentes reutilizáveis em `src/components/`.