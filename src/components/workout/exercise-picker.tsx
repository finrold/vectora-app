import { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ExerciseRow } from '@/lib/workouts';
import { ActionButton, MutedText, equipmentLabel, muscleGroupLabel } from './workout-ui';

type Props = {
  visible: boolean;
  exercises: ExerciseRow[];
  onSelect: (exercise: ExerciseRow) => void;
  onClose: () => void;
};

type MuscleSection = { muscleGroup: string; exercises: ExerciseRow[] };

// Agrupa na ordem em que os exercícios chegam, que já vem ordenada por muscle_group e name.
function groupByMuscle(exercises: ExerciseRow[]): MuscleSection[] {
  const sections: MuscleSection[] = [];
  for (const exercise of exercises) {
    const last = sections[sections.length - 1];
    if (last && last.muscleGroup === exercise.muscle_group) {
      last.exercises.push(exercise);
    } else {
      sections.push({ muscleGroup: exercise.muscle_group, exercises: [exercise] });
    }
  }
  return sections;
}

export function ExercisePicker({ visible, exercises, onSelect, onClose }: Props) {
  const colors = useTheme();
  const sections = useMemo(() => groupByMuscle(exercises), [exercises]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Escolher exercício</Text>
          <ActionButton label="Fechar" tone="secondary" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {exercises.length === 0 ? <MutedText>Catálogo de exercícios vazio.</MutedText> : null}
          {sections.map((section) => (
            <View key={section.muscleGroup} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                {muscleGroupLabel(section.muscleGroup)}
              </Text>
              {section.exercises.map((exercise) => (
                <Pressable
                  key={exercise.id}
                  accessibilityRole="button"
                  accessibilityLabel={exercise.name}
                  onPress={() => onSelect(exercise)}
                  style={({ pressed }) => [
                    styles.option,
                    { backgroundColor: colors.backgroundElement, opacity: pressed ? 0.6 : 1 },
                  ]}>
                  <Text style={[styles.optionName, { color: colors.text }]}>{exercise.name}</Text>
                  <Text style={[styles.optionMeta, { color: colors.textSecondary }]}>
                    {equipmentLabel(exercise.equipment)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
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
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  option: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.half,
  },
  optionName: {
    fontSize: 16,
    fontWeight: '600',
  },
  optionMeta: {
    fontSize: 13,
  },
});
