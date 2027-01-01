import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listHistory, type HistoryEntry } from '@/lib/workouts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native';
import {
    Card,
    GENERIC_LOAD_ERROR,
    LoadError,
    MutedText,
    displayDateFromInstant,
    focusLabel,
    formatNumber,
} from './workout-ui';

type LoadStatus = 'loading' | 'ready' | 'error';

export function HistoryList() {
  const colors = useTheme();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  // setState só nos callbacks da promise. Trocar reloadKey recarrega o histórico.
  useEffect(() => {
    let active = true;
    listHistory().then(
      (rows) => {
        if (active) {
          setEntries(rows);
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
  }, [reloadKey]);

  function retry() {
    setStatus('loading');
    setReloadKey((key) => key + 1);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {status === 'loading' ? <ActivityIndicator color={colors.text} /> : null}

      {status === 'error' ? <LoadError message={GENERIC_LOAD_ERROR} onRetry={retry} /> : null}

      {status === 'ready' && entries.length === 0 ? (
        <MutedText>
          Nenhuma sessão concluída ainda. Inicie uma sessão a partir de uma ficha na aba Treino.
        </MutedText>
      ) : null}

      {status === 'ready'
        ? entries.map((entry) => (
            <Card key={entry.id}>
              <Text style={[styles.date, { color: colors.text }]}>
                {displayDateFromInstant(entry.startedAt)} · {focusLabel(entry.focus)}
              </Text>
              <MutedText>{entry.templateName ?? 'Ficha removida'}</MutedText>
              <MutedText>
                {entry.setCount} {entry.setCount === 1 ? 'série' : 'séries'} · Volume{' '}
                {formatNumber(entry.volumeKg, 2)} kg
              </MutedText>
            </Card>
          ))
        : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  date: {
    fontSize: 16,
    fontWeight: '700',
  },
});
