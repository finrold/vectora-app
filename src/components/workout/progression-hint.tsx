import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Spacing } from '@/constants/theme';
import { suggestDoubleProgression, type SetRecord } from '@/domain/workouts';
import { useTheme } from '@/hooks/use-theme';
import { getLastCompletedSets, type SetLog, type TemplateItemRow } from '@/lib/workouts';
import { MutedText, formatNumber, useStatusPalette } from './workout-ui';

type Props = {
  exerciseId: string;
  // Item do Template para a sugestão. Null quando o exercício não faz parte da ficha.
  item: TemplateItemRow | null;
};

type LoadStatus = 'loading' | 'ready' | 'error';

// Mostra as Séries da última Sessão Concluída com o exercício e a Sugestão de Dupla Progressão.
// Quem monta a Sugestão é o domínio. Aqui só há apresentação.
export function ProgressionHint({ exerciseId, item }: Props) {
  const colors = useTheme();
  const palette = useStatusPalette();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [lastSets, setLastSets] = useState<SetLog[]>([]);

  // A tela remonta este componente por exercício (key), então o efeito roda uma vez por exercício.
  useEffect(() => {
    let active = true;
    getLastCompletedSets(exerciseId).then(
      (sets) => {
        if (active) {
          setLastSets(sets);
          setStatus('ready');
        }
      },
      () => {
        if (active) {
          setStatus('error');
        }
      },
    );
    return () => {
      active = false;
    };
  }, [exerciseId]);

  if (status === 'loading') {
    return <ActivityIndicator color={colors.text} />;
  }

  if (status === 'error') {
    return <MutedText>Não foi possível carregar o último treino.</MutedText>;
  }

  if (lastSets.length === 0) {
    return <MutedText>Sem histórico</MutedText>;
  }

  const records: SetRecord[] = lastSets.map((set) => ({
    setNumber: set.set_number,
    weightKg: set.weight_kg,
    reps: set.reps,
  }));
  const lastText = records.map((set) => `${formatNumber(set.weightKg)} kg × ${set.reps}`).join(' · ');
  const suggestion = item
    ? suggestDoubleProgression(records, {
        targetSets: item.target_sets,
        repMin: item.rep_min,
        repMax: item.rep_max,
        loadStepKg: item.load_step_kg,
      })
    : null;

  return (
    <View style={{ gap: Spacing.half }}>
      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>Último treino: {lastText}</Text>
      {suggestion?.kind === 'increase' ? (
        <Text style={{ color: palette.success, fontSize: 15, fontWeight: '600' }}>
          Sugestão: subir para {formatNumber(suggestion.loadKg)} kg, com {suggestion.repsMin} a{' '}
          {suggestion.repsMax} reps
        </Text>
      ) : null}
      {suggestion?.kind === 'maintain' ? (
        <Text style={{ color: colors.text, fontSize: 15 }}>
          Sugestão: manter {formatNumber(suggestion.loadKg)} kg, buscando {suggestion.repsMin} a{' '}
          {suggestion.repsMax} reps
        </Text>
      ) : null}
    </View>
  );
}
