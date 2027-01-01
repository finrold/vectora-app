import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
    findOpenSession,
    listTemplates,
    startSession,
    type Template,
    type WorkoutSession,
} from '@/lib/workouts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import {
    ActionButton,
    Card,
    GENERIC_LOAD_ERROR,
    GENERIC_SAVE_ERROR,
    LoadError,
    MutedText,
    StatusText,
    displayDateFromInstant,
    focusLabel,
} from './workout-ui';
import { PresetModal } from './preset-modal';

type Props = {
  onNew: () => void;
  onEdit: (templateId: string) => void;
  onOpenSession: () => void;
  onOpenHistory: () => void;
};

type LoadStatus = 'loading' | 'ready' | 'error';

export function TemplateList({ onNew, onEdit, onOpenSession, onOpenHistory }: Props) {
  const colors = useTheme();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [openSession, setOpenSession] = useState<WorkoutSession | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [presetsOpen, setPresetsOpen] = useState(false);

  // setState só nos callbacks da promise. Trocar reloadKey recarrega os dados.
  useEffect(() => {
    let active = true;
    Promise.all([listTemplates(), findOpenSession()]).then(
      ([loadedTemplates, open]) => {
        if (active) {
          setTemplates(loadedTemplates);
          setOpenSession(open);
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

  async function handleStart(templateId: string) {
    setStartError(null);
    setStartingId(templateId);
    try {
      // Com Sessão em Andamento, startSession devolve essa Sessão em vez de criar outra.
      await startSession(templateId);
      onOpenSession();
    } catch {
      setStartError(GENERIC_SAVE_ERROR);
    } finally {
      setStartingId(null);
    }
  }

  function retry() {
    setStatus('loading');
    setReloadKey((key) => key + 1);
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.actions}>
        <ActionButton label="Nova ficha" onPress={onNew} />
        <ActionButton
          label="Modelos prontos"
          tone="secondary"
          disabled={status !== 'ready'}
          onPress={() => setPresetsOpen(true)}
        />
        <ActionButton label="Histórico" tone="secondary" onPress={onOpenHistory} />
      </View>

      {status === 'loading' ? <ActivityIndicator color={colors.text} /> : null}

      {status === 'error' ? <LoadError message={GENERIC_LOAD_ERROR} onRetry={retry} /> : null}

      {status === 'ready' && openSession ? (
        <Card title="Sessão em andamento">
          <MutedText>
            {focusLabel(openSession.focus)} · iniciada em {displayDateFromInstant(openSession.started_at)}
          </MutedText>
          <ActionButton label="Retomar sessão" tone="secondary" onPress={onOpenSession} />
        </Card>
      ) : null}

      {status === 'ready' && templates.length === 0 ? (
        <MutedText>Nenhuma ficha ainda. Crie a primeira para iniciar uma sessão.</MutedText>
      ) : null}

      {status === 'ready'
        ? templates.map((template) => (
            <Card key={template.id} title={template.name}>
              <MutedText>
                {focusLabel(template.focus)} · {template.items.length}{' '}
                {template.items.length === 1 ? 'exercício' : 'exercícios'}
              </MutedText>
              <View style={styles.actions}>
                <ActionButton
                  label="Iniciar"
                  busy={startingId === template.id}
                  disabled={startingId !== null}
                  onPress={() => void handleStart(template.id)}
                />
                <ActionButton
                  label="Editar"
                  tone="secondary"
                  disabled={startingId !== null}
                  onPress={() => onEdit(template.id)}
                />
              </View>
            </Card>
          ))
        : null}

      {startError ? <StatusText tone="error">{startError}</StatusText> : null}
      <PresetModal
        visible={presetsOpen}
        existingTemplateNames={templates.map((template) => template.name)}
        onClose={(changed) => {
          setPresetsOpen(false);
          if (changed) {
            setStatus('loading');
            setReloadKey((key) => key + 1);
          }
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
});
