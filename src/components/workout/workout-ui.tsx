// Peças visuais e textos compartilhados pelas visões da aba Treino. Sem regras de negócio.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { STATUS_COLORS } from '@/constants/status-colors';
import { Spacing } from '@/constants/theme';
import { isoToBrDate } from '@/domain/body-forms';
import { localIsoDateFromInstant, type Focus } from '@/domain/workouts';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

export const GENERIC_SAVE_ERROR = 'Não foi possível salvar. Tente de novo.';
export const GENERIC_ACTION_ERROR = 'Não foi possível concluir a ação. Tente de novo.';
export const GENERIC_LOAD_ERROR = 'Não foi possível carregar. Tente de novo.';

const FOCUS_LABELS: Record<Focus, string> = {
  superior: 'Superior',
  inferior: 'Inferior',
  fullbody: 'Full body',
};

const MUSCLE_GROUP_LABELS: Record<string, string> = {
  abdomen: 'Abdômen',
  biceps: 'Bíceps',
  costas: 'Costas',
  gluteo: 'Glúteo',
  ombro: 'Ombro',
  panturrilha: 'Panturrilha',
  peito: 'Peito',
  posterior: 'Posterior',
  quadriceps: 'Quadríceps',
  triceps: 'Tríceps',
};

const EQUIPMENT_LABELS: Record<string, string> = {
  barra: 'Barra',
  cabo: 'Cabo',
  halter: 'Halter',
  maquina: 'Máquina',
  peso_corporal: 'Peso corporal',
};

export function focusLabel(focus: Focus): string {
  return FOCUS_LABELS[focus];
}

export function muscleGroupLabel(muscleGroup: string): string {
  return MUSCLE_GROUP_LABELS[muscleGroup] ?? muscleGroup;
}

export function equipmentLabel(equipment: string): string {
  return EQUIPMENT_LABELS[equipment] ?? equipment;
}

// Data de exibição em dd-mm-aaaa, calculada no fuso do dispositivo a partir do instante ISO.
export function displayDateFromInstant(instantIso: string): string {
  return isoToBrDate(localIsoDateFromInstant(instantIso));
}

// Número com vírgula decimal. Com digits, fixa as casas decimais.
export function formatNumber(value: number, digits?: number): string {
  const text = digits === undefined ? String(value) : value.toFixed(digits);
  return text.replace('.', ',');
}

// Cores de status pelo tema ativo. Os pares vêm de status-colors.ts, com contraste medido nos dois temas.
export function useStatusPalette() {
  const scheme = useColorScheme();
  return STATUS_COLORS[scheme === 'dark' ? 'dark' : 'light'];
}

export function StatusText({ tone, children }: { tone: 'success' | 'error'; children: ReactNode }) {
  const palette = useStatusPalette();
  return (
    <Text style={[styles.statusText, { color: tone === 'error' ? palette.error : palette.success }]}>
      {children}
    </Text>
  );
}

export function MutedText({ children }: { children: ReactNode }) {
  const colors = useTheme();
  return <Text style={[styles.mutedText, { color: colors.textSecondary }]}>{children}</Text>;
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.backgroundElement }]}>
      {title ? <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text> : null}
      {children}
    </View>
  );
}

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  busy?: boolean;
};

export function ActionButton({ label, onPress, tone = 'primary', disabled = false, busy = false }: ActionButtonProps) {
  const colors = useTheme();
  const palette = useStatusPalette();
  const background =
    tone === 'primary' ? colors.text : tone === 'secondary' ? colors.backgroundSelected : colors.backgroundElement;
  const labelColor = tone === 'primary' ? colors.background : tone === 'danger' ? palette.error : colors.text;
  const inactive = disabled || busy;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: inactive || pressed ? 0.6 : 1 },
      ]}>
      {busy ? (
        <ActivityIndicator color={labelColor} />
      ) : (
        <Text style={[styles.buttonLabel, { color: labelColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

// Texto de ação pequeno, para botões dentro de listas.
export function LinkButton({ label, onPress, tone = 'secondary' }: { label: string; onPress: () => void; tone?: 'secondary' | 'danger' }) {
  const colors = useTheme();
  const palette = useStatusPalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}>
      <Text style={[styles.linkLabel, { color: tone === 'danger' ? palette.error : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

// Mensagem de erro com botão para tentar de novo a carga.
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card>
      <StatusText tone="error">{message}</StatusText>
      <ActionButton label="Tentar novamente" tone="secondary" onPress={onRetry} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  statusText: {
    fontSize: 15,
  },
  mutedText: {
    fontSize: 14,
  },
  button: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  linkLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
});
