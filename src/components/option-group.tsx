import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Option<T extends string> = { value: T; label: string };

type OptionGroupProps<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  /** Recebe null quando `clearable` está ativo e a opção já selecionada é tocada de novo. */
  onChange: (value: T | null) => void;
  clearable?: boolean;
  disabled?: boolean;
};

export function OptionGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  clearable = false,
  disabled = false,
}: OptionGroupProps<T>) {
  const colors = useTheme();

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.row}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(selected && clearable ? null : option.value)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: selected ? colors.backgroundSelected : colors.backgroundElement,
                  opacity: pressed || disabled ? 0.6 : 1,
                },
              ]}>
              <Text style={[styles.optionLabel, { color: selected ? colors.text : colors.textSecondary }]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.half,
  },
  label: {
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  option: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});
