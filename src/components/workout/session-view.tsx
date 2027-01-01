import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Spacing } from '@/constants/theme';
import { rpeToRir, summarizeSession, type SetRecord } from '@/domain/workouts';
import { useTheme } from '@/hooks/use-theme';
import {
  deleteSet,
  discardSession,
  findOpenSession,
  finishSession,
  listExercises,
  listSetsForSession,
  listTemplates,
  type ExerciseRow,
  type SetLog,
  type Template,
  type TemplateItemRow,
  type WorkoutSession,
} from '@/lib/workouts';
import { ProgressionHint } from './progression-hint';
import { SetForm } from './set-form';
import {
  ActionButton,
  Card,
  GENERIC_ACTION_ERROR,
  GENERIC_LOAD_ERROR,
  LinkButton,
  LoadError,
  MutedText,
  StatusText,
  displayDateFromInstant,
  focusLabel,
  formatNumber,
} from './workout-ui';

type Props = {
  onExit: () => void;
};

type SessionData = {
  session: WorkoutSession;
  template: Template | null;
  exercises: ExerciseRow[];
  sets: SetLog[];
};

// Uma linha da tela: um Item da ficha, ou um exercício que só aparece nas Séries (ficha já alterada).
type Entry = { exerciseId: string; name: string; item: TemplateItemRow | null };

type LoadStatus = 'loading' | 'ready' | 'error' | 'none';
type BusyAction = 'finish' | 'discard' | null;

const UNKNOWN_EXERCISE = 'Exercício removido do catálogo';

async function fetchSessionData(): Promise<SessionData | null> {
  const session = await findOpenSession();
  if (!session) {
    return null;
  }
  const [exercises, templates, sets] = await Promise.all([
    listExercises(),
    session.template_id ? listTemplates() : Promise.resolve([] as Template[]),
    listSetsForSession(session.id),
  ]);
  const template = templates.find((row) => row.id === session.template_id) ?? null;
  return { session, template, exercises, sets };
}

function buildEntries(data: SessionData): Entry[] {
  const nameById = new Map(data.exercises.map((exercise) => [exercise.id, exercise.name]));
  const entries: Entry[] = (data.template?.items ?? []).map((item) => ({
    exerciseId: item.exercise_id,
    name: nameById.get(item.exercise_id) ?? UNKNOWN_EXERCISE,
    item,
  }));

  const known = new Set(entries.map((entry) => entry.exerciseId));
  for (const set of data.sets) {
    if (!known.has(set.exercise_id)) {
      known.add(set.exercise_id);
      entries.push({
        exerciseId: set.exercise_id,
        name: nameById.get(set.exercise_id) ?? UNKNOWN_EXERCISE,
        item: null,
      });
    }
  }
  return entries;
}

function goalText(item: TemplateItemRow | null): string {
  return item ? `Meta ${item.target_sets} séries · ${item.rep_min} a ${item.rep_max} reps · ` : '';
}

export function SessionView({ onExit }: Props) {
  const colors = useTheme();
  const [loadStatus, setLoadStatus] = useState<LoadStatus>('loading');
  const [data, setData] = useState<SessionData | null>(null);
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null);
  const [editing, setEditing] = useState<SetLog | null>(null);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  // setState só nos callbacks da promise. Trocar reloadKey recarrega a Sessão.
  useEffect(() => {
    let active = true;
    fetchSessionData().then(
      (loaded) => {
        if (active) {
          setData(loaded);
          setLoadStatus(loaded ? 'ready' : 'none');
        }
      },
      () => {
        if (active) {
          setLoadStatus('error');
        }
      },
    );
    return () => {
      active = false;
    };
  }, [reloadKey]);

  // Recarrega só as Séries. Recarregar a Sessão inteira remontaria os formulários e apagaria o que foi digitado.
  async function refreshSets(sessionId: string) {
    try {
      const sets = await listSetsForSession(sessionId);
      setData((current) => (current ? { ...current, sets } : current));
    } catch {
      setMessage(GENERIC_LOAD_ERROR);
    }
  }

  function toggleExercise(exerciseId: string) {
    setActiveExerciseId((current) => (current === exerciseId ? null : exerciseId));
    setEditing(null);
  }

  function handleSaved() {
    setEditing(null);
    if (data) {
      void refreshSets(data.session.id);
    }
  }

  async function removeSet(set: SetLog) {
    setMessage(null);
    try {
      await deleteSet(set.id);
      setEditing((current) => (current?.id === set.id ? null : current));
      if (data) {
        await refreshSets(data.session.id);
      }
    } catch {
      setMessage(GENERIC_ACTION_ERROR);
    }
  }

  function handleRemoveSet(set: SetLog) {
    Alert.alert('Remover série', `A série ${set.set_number} será apagada. As demais mantêm o número.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => void removeSet(set) },
    ]);
  }

  async function finish() {
    if (!data) {
      return;
    }
    setBusy('finish');
    setMessage(null);
    try {
      await finishSession(data.session.id);
      onExit();
    } catch {
      setMessage(GENERIC_ACTION_ERROR);
    } finally {
      setBusy(null);
    }
  }

  function handleFinish() {
    if (!data) {
      return;
    }
    if (data.sets.length === 0) {
      Alert.alert('Finalizar sem séries?', 'A sessão será concluída sem nenhuma série registrada.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Finalizar', onPress: () => void finish() },
      ]);
      return;
    }
    void finish();
  }

  async function discard() {
    if (!data) {
      return;
    }
    setBusy('discard');
    setMessage(null);
    try {
      await discardSession(data.session.id);
      onExit();
    } catch {
      setMessage(GENERIC_ACTION_ERROR);
    } finally {
      setBusy(null);
    }
  }

  function handleDiscard() {
    Alert.alert(
      'Descartar sessão?',
      'A sessão e todas as séries registradas serão apagadas. Ela não aparece no histórico.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => void discard() },
      ],
    );
  }

  function retry() {
    setLoadStatus('loading');
    setReloadKey((key) => key + 1);
  }

  if (loadStatus === 'loading') {
    return <ActivityIndicator color={colors.text} style={styles.loader} />;
  }

  if (loadStatus === 'error') {
    return <LoadError message={GENERIC_LOAD_ERROR} onRetry={retry} />;
  }

  if (loadStatus === 'none' || !data) {
    return (
      <Card>
        <MutedText>Nenhuma sessão em andamento.</MutedText>
        <ActionButton label="Voltar às fichas" tone="secondary" onPress={onExit} />
      </Card>
    );
  }

  const entries = buildEntries(data);
  const summary = summarizeSession(
    data.sets.map<SetRecord>((set) => ({ setNumber: set.set_number, weightKg: set.weight_kg, reps: set.reps })),
  );
  const templateRemoved = data.template === null;
  const isBusy = busy !== null;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card title={data.template?.name ?? 'Ficha removida'}>
        <MutedText>
          {focusLabel(data.session.focus)} · iniciada em {displayDateFromInstant(data.session.started_at)}
        </MutedText>
        <MutedText>
          {summary.setCount} {summary.setCount === 1 ? 'série' : 'séries'} · Volume{' '}
          {formatNumber(summary.volumeKg, 2)} kg
        </MutedText>
      </Card>

      {templateRemoved && entries.length === 0 ? (
        <MutedText>A ficha foi removida e não há exercícios para registrar. Finalize ou descarte a sessão.</MutedText>
      ) : null}

      {entries.map((entry) => {
        const active = activeExerciseId === entry.exerciseId;
        const setsHere = data.sets
          .filter((set) => set.exercise_id === entry.exerciseId)
          .sort((a, b) => a.set_number - b.set_number);

        return (
          <Card key={entry.exerciseId}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={entry.name}
              accessibilityState={{ expanded: active }}
              onPress={() => toggleExercise(entry.exerciseId)}
              style={styles.exerciseHeader}>
              <Text style={[styles.exerciseName, { color: colors.text }]}>{entry.name}</Text>
              <MutedText>
                {goalText(entry.item)}Registradas {setsHere.length}
              </MutedText>
            </Pressable>

            {active ? (
              <View style={styles.exerciseBody}>
                <ProgressionHint exerciseId={entry.exerciseId} item={entry.item} />

                {setsHere.map((set) => (
                  <View key={set.id} style={styles.setRow}>
                    <View style={styles.setText}>
                      <Text style={[styles.setLabel, { color: colors.text }]}>
                        Série {set.set_number}: {formatNumber(set.weight_kg)} kg × {set.reps}
                      </Text>
                      <MutedText>{set.rpe === null ? 'Sem RIR' : `RIR ${formatNumber(rpeToRir(set.rpe))}`}</MutedText>
                    </View>
                    <LinkButton label="Corrigir" onPress={() => setEditing(set)} />
                    <LinkButton label="Remover" tone="danger" onPress={() => handleRemoveSet(set)} />
                  </View>
                ))}

                <SetForm
                  key={`${entry.exerciseId}:${editing?.id ?? 'new'}`}
                  sessionId={data.session.id}
                  exerciseId={entry.exerciseId}
                  editing={editing && editing.exercise_id === entry.exerciseId ? editing : null}
                  onSaved={handleSaved}
                  onCancelEdit={() => setEditing(null)}
                />
              </View>
            ) : null}
          </Card>
        );
      })}

      {message ? <StatusText tone="error">{message}</StatusText> : null}

      <ActionButton
        label="Finalizar sessão"
        busy={busy === 'finish'}
        disabled={isBusy}
        onPress={handleFinish}
      />
      <ActionButton label="Descartar sessão" tone="danger" disabled={isBusy} onPress={handleDiscard} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loader: {
    marginTop: Spacing.four,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  exerciseHeader: {
    gap: Spacing.half,
  },
  exerciseName: {
    fontSize: 17,
    fontWeight: '700',
  },
  exerciseBody: {
    gap: Spacing.three,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  setText: {
    flex: 1,
    gap: Spacing.half,
  },
  setLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});
