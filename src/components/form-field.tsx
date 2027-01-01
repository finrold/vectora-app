import { StyleSheet, Text, TextInput, type TextInputProps, useColorScheme, View } from 'react-native';

import { STATUS_COLORS } from '@/constants/status-colors';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
  // Texto de apoio abaixo do rótulo. Sem hint, a renderização é a mesma de antes.
  hint?: string;
};

export function TextField({ label, error, hint, style, ...inputProps }: TextFieldProps) {
  const colors = useTheme();
  const scheme = useColorScheme();
  const errorColor = STATUS_COLORS[scheme === 'dark' ? 'dark' : 'light'].error;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      {hint ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSecondary}
        {...inputProps}
        style={[
          styles.input,
          { color: colors.text, backgroundColor: colors.backgroundElement },
          style,
        ]}
      />
      {error ? <Text style={[styles.error, { color: errorColor }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.half,
  },
  label: {
    fontSize: 14,
  },
  hint: {
    fontSize: 13,
  },
  input: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  error: {
    fontSize: 13,
  },
});
