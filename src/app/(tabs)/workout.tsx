import { HistoryList } from '@/components/workout/history-list';
import { SessionView } from '@/components/workout/session-view';
import { TemplateEditor } from '@/components/workout/template-editor';
import { TemplateList } from '@/components/workout/template-list';
import { ActionButton } from '@/components/workout/workout-ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Visões internas da aba Treino. Não há rotas novas em (tabs), então a barra de abas não muda.
type WorkoutView =
  | { kind: 'list' }
  | { kind: 'editor'; templateId: string | null }
  | { kind: 'session' }
  | { kind: 'history' };

function titleFor(view: WorkoutView): string {
  switch (view.kind) {
    case 'list':
      return 'Treino';
    case 'editor':
      return view.templateId ? 'Editar ficha' : 'Nova ficha';
    case 'session':
      return 'Sessão';
    case 'history':
      return 'Histórico';
  }
}

export default function WorkoutScreen() {
  const colors = useTheme();
  const [view, setView] = useState<WorkoutView>({ kind: 'list' });

  const goToList = () => setView({ kind: 'list' });

  function renderView() {
    switch (view.kind) {
      case 'list':
        return (
          <TemplateList
            onNew={() => setView({ kind: 'editor', templateId: null })}
            onEdit={(templateId) => setView({ kind: 'editor', templateId })}
            onOpenSession={() => setView({ kind: 'session' })}
            onOpenHistory={() => setView({ kind: 'history' })}
          />
        );
      case 'editor':
        return <TemplateEditor templateId={view.templateId} onDone={goToList} />;
      case 'session':
        return <SessionView onExit={goToList} />;
      case 'history':
        return <HistoryList />;
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          {view.kind !== 'list' ? (
            <ActionButton label="Voltar" tone="secondary" onPress={goToList} />
          ) : null}
          <Text style={[styles.title, { color: colors.text }]}>{titleFor(view)}</Text>
        </View>
        <View style={styles.body}>{renderView()}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
});
