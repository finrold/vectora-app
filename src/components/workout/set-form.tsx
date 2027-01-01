import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TextField } from '@/components/form-field';
import { Spacing } from '@/constants/theme';
import { rpeToRir, validateSetInput } from '@/domain/workouts';
import { recordSet, updateSet, type SetLog } from '@/lib/workouts';
import { ActionButton, GENERIC_SAVE_ERROR, StatusText, formatNumber } from './workout-ui';

type Props = {
  sessionId: string;
  exerciseId: string;
  // Série em correção. Null quando o formulário registra uma Série nova.
  editing: SetLog | null;
  onSaved: () => void;
  onCancelEdit: () => void;
};

type FieldErrors = Partial<Record<'weightKg' | 'reps' | 'rir', string>>;

// A tela usa key={exercício + Série em correção}. Trocar de exercício ou de correção remonta o formulário,
// e recarregar as Séries não apaga o que foi digitado.
export function SetForm({ sessionId, exerciseId, editing, onSaved, onCancelEdit }: Props) {
  const [weightText, setWeightText] = useState(() => (editing ? formatNumber(editing.weight_kg) : ''));
  const [repsText, setRepsText] = useState(() => (editing ? String(editing.reps) : ''));
  const [rirText, setRirText] = useState(() =>
    editing && editing.rpe !== null ? formatNumber(rpeToRir(editing.rpe)) : '',
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    const result = validateSetInput({ weightText, repsText, rirText });
    if (!result.ok) {
      setErrors(result.errors as FieldErrors);
      setMessage(null);
      return;
    }

    setErrors({});
    setMessage(null);
    setSaving(true);
    try {
      if (editing) {
        await updateSet(editing.id, result.value);
      } else {
        await recordSet(sessionId, exerciseId, result.value);
        setRirText('');
      }
      onSaved();
    } catch {
      setMessage(GENERIC_SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.form}>
      <TextField
        label="Carga (kg)"
        hint="Vírgula ou ponto. Use 0 para peso corporal."
        value={weightText}
        onChangeText={(text) => {
          setWeightText(text);
          setErrors((current) => ({ ...current, weightKg: undefined }));
        }}
        error={errors.weightKg}
        keyboardType="decimal-pad"
        editable={!saving}
      />
      <TextField
        label="Repetições"
        value={repsText}
        onChangeText={(text) => {
          setRepsText(text);
          setErrors((current) => ({ ...current, reps: undefined }));
        }}
        error={errors.reps}
        keyboardType="number-pad"
        editable={!saving}
      />
      <TextField
        label="RIR (opcional)"
        hint="Repetições que faltavam para a falha, de 0 a 5"
        value={rirText}
        onChangeText={(text) => {
          setRirText(text);
          setErrors((current) => ({ ...current, rir: undefined }));
        }}
        error={errors.rir}
        keyboardType="number-pad"
        editable={!saving}
      />
      {message ? <StatusText tone="error">{message}</StatusText> : null}
      <View style={styles.actions}>
        <ActionButton
          label={editing ? 'Salvar correção' : 'Registrar série'}
          busy={saving}
          onPress={() => void handleSubmit()}
        />
        {editing ? (
          <ActionButton label="Cancelar correção" tone="secondary" disabled={saving} onPress={onCancelEdit} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
});
