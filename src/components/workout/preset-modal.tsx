import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spacing } from '@/constants/theme';
import type { Goal } from '@/domain/metrics';
import {
  PRESET_PROGRAMS,
  applyDrafts,
  isRecommended,
  planApplication,
  resolveProgram,
  sortProgramsForGoal,
  type ApplicationPlan,
  type PresetProgram,
  type ResolvedProgram,
} from '@/domain/workout-presets';
import { useTheme } from '@/hooks/use-theme';
import { fetchProfile } from '@/lib/body-repository';
import { listExercises, saveTemplate, type ExerciseRow } from '@/lib/workouts';
import { useSessionStore } from '@/lib/session-store';
import {
  ActionButton,
  Card,
  GENERIC_LOAD_ERROR,
  GENERIC_SAVE_ERROR,
  LoadError,
  MutedText,
  StatusText,
  focusLabel,
} from './workout-ui';

type Props = {
  visible: boolean;
  existingTemplateNames: string[];
  onClose: (changed: boolean) => void;
};

type LoadStatus = 'loading' | 'ready' | 'error';

type ProgramView = {
  program: PresetProgram;
  recommended: boolean;
  resolved: ResolvedProgram;
  plan: ApplicationPlan;
};

const LEVEL_LABELS: Record<PresetProgram['level'], string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
};

// Objetivo do perfil. Falha ou ausência de sessão vira null, e a lista segue na ordem do catálogo.
async function loadGoal(userId: string | null): Promise<Goal | null> {
  if (userId === null) {
    return null;
  }
  try {
    const profile = await fetchProfile(userId);
    return profile?.goal ?? null;
  } catch {
    return null;
  }
}

export function PresetModal({ visible, existingTemplateNames, onClose }: Props) {
  const colors = useTheme();
  const userId = useSessionStore((state) => state.session?.user.id ?? null);

  const [status, setStatus] = useState<LoadStatus>('loading');
  const [exercises, setExercises] = useState<ExerciseRow[]>([]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  // Nomes gravados nesta abertura. Evitam regravar fichas antes de a lista do pai recarregar.
  const [savedNames, setSavedNames] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  // Guarda se alguma ficha foi gravada nesta abertura, para informar o pai ao fechar.
  const changedRef = useRef(false);

  // setState só nos callbacks da promise. Trocar loadKey recarrega os dados.
  useEffect(() => {
    if (!visible) {
      return;
    }
    let active = true;
    Promise.all([listExercises(), loadGoal(userId)]).then(
      ([loadedExercises, loadedGoal]) => {
        if (active) {
          setExercises(loadedExercises);
          setGoal(loadedGoal);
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
  }, [visible, loadKey, userId]);

  const sortedPrograms = useMemo(() => sortProgramsForGoal(PRESET_PROGRAMS, goal), [goal]);

  const views: ProgramView[] = useMemo(() => {
    const applied = [...existingTemplateNames, ...savedNames];
    return sortedPrograms.map((program) => {
      const resolved = resolveProgram(program, exercises);
      return {
        program,
        recommended: isRecommended(program, goal),
        resolved,
        plan: planApplication(resolved.drafts, applied),
      };
    });
  }, [sortedPrograms, exercises, existingTemplateNames, savedNames, goal]);

  function finish(changed: boolean) {
    changedRef.current = false;
    setSavedNames([]);
    setApplyError(null);
    onClose(changed);
  }

  function handleClose() {
    if (busyId !== null) {
      return;
    }
    finish(changedRef.current);
  }

  function retry() {
    setStatus('loading');
    setLoadKey((key) => key + 1);
  }

  function handleApply(program: PresetProgram, plan: ApplicationPlan) {
    setApplyError(null);
    setBusyId(program.id);
    void applyDrafts(plan.toSave, saveTemplate).then((result) => {
      const savedDrafts = plan.toSave.slice(0, result.savedCount);
      if (savedDrafts.length > 0) {
        changedRef.current = true;
        setSavedNames((names) => [...names, ...savedDrafts.map((draft) => draft.name)]);
      }
      setBusyId(null);
      if (result.error) {
        setApplyError(`${GENERIC_SAVE_ERROR} ${result.savedCount} de ${plan.toSave.length} fichas gravadas.`);
        return;
      }
      finish(true);
    });
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Modelos prontos</Text>
          <ActionButton label="Fechar" tone="secondary" disabled={busyId !== null} onPress={handleClose} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {status === 'loading' ? <ActivityIndicator color={colors.text} /> : null}
          {status === 'error' ? (
            <LoadError
              message={GENERIC_LOAD_ERROR}
              onRetry={retry}
            />
          ) : null}
          {status === 'ready' && applyError ? <StatusText tone="error">{applyError}</StatusText> : null}
          {status === 'ready'
            ? views.map(({ program, recommended, resolved, plan }) => {
                const alreadyApplied = plan.toSave.length === 0;
                const busy = busyId === program.id;
                const label = alreadyApplied ? 'Programa já aplicado' : 'Aplicar programa';
                const disabled = busyId !== null || alreadyApplied || !resolved.canApply;
                return (
                  <Card key={program.id} title={program.name}>
                    {recommended ? (
                      <Text style={[styles.badge, { color: colors.text, backgroundColor: colors.backgroundSelected }]}>
                        Recomendado para você
                      </Text>
                    ) : null}
                    <MutedText>
                      {LEVEL_LABELS[program.level]} · {program.daysPerWeek} dias por semana
                    </MutedText>
                    <MutedText>{program.description}</MutedText>
                    <View style={styles.templates}>
                      {program.templates.map((template) => (
                        <View key={template.name} style={styles.template}>
                          <Text style={[styles.templateName, { color: colors.text }]}>
                            {template.name} · {focusLabel(template.focus)}
                          </Text>
                          <MutedText>{template.items.map((item) => item.exerciseName).join(', ')}</MutedText>
                        </View>
                      ))}
                    </View>
                    {!resolved.canApply
                      ? resolved.warnings.map((warning) => (
                          <StatusText key={warning.message} tone="error">
                            {warning.message}
                          </StatusText>
                        ))
                      : null}
                    <ActionButton
                      label={label}
                      busy={busy}
                      disabled={disabled}
                      onPress={() => handleApply(program, plan)}
                    />
                  </Card>
                );
              })
            : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  badge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  templates: {
    gap: Spacing.two,
  },
  template: {
    gap: Spacing.half,
  },
  templateName: {
    fontSize: 14,
    fontWeight: '600',
  },
});
