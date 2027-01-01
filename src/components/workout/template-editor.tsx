import { TextField } from '@/components/form-field';
import { OptionGroup, type Option } from '@/components/option-group';
import { Spacing } from '@/constants/theme';
import { parseDecimal } from '@/domain/body-forms';
import { validateTemplateItem, type Focus, type TemplateItemInput } from '@/domain/workouts';
import { useTheme } from '@/hooks/use-theme';
import {
    deleteTemplate,
    listExercises,
    listTemplates,
    saveTemplate,
    type ExerciseRow,
    type Template,
    type TemplateDraft,
    type TemplateDraftItem,
} from '@/lib/workouts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { ExercisePicker } from './exercise-picker';
import {
    ActionButton,
    Card,
    GENERIC_ACTION_ERROR,
    GENERIC_LOAD_ERROR,
    GENERIC_SAVE_ERROR,
    LoadError,
    MutedText,
    StatusText,
    muscleGroupLabel,
} from './workout-ui';

type Props = {
  templateId: string | null;
  onDone: () => void;
};

// Campos de texto de um Item. Os números são convertidos só na hora de validar.
type ItemField = 'targetSets' | 'repMin' | 'repMax' | 'loadStepKg' | 'restSeconds';

type DraftItem = {
  key: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  targetSets: string;
  repMin: string;
  repMax: string;
  loadStepKg: string;
  restSeconds: string;
  errors: Partial<Record<ItemField, string>>;
};

type LoadStatus = 'loading' | 'ready' | 'error';

const FOCUS_OPTIONS: Option<Focus>[] = [
  { value: 'superior', label: 'Superior' },
  { value: 'inferior', label: 'Inferior' },
  { value: 'fullbody', label: 'Full body' },
];

const DEFAULT_ITEM = {
  targetSets: '3',
  repMin: '8',
  repMax: '12',
  loadStepKg: '2',
  restSeconds: '90',
};

const REQUIRED_TEXT = 'Campo obrigatório';

let keyCounter = 0;
function newKey(): string {
  keyCounter += 1;
  return `item-${keyCounter}`;
}

// Texto que não vira número vira NaN, e validateTemplateItem o recusa.
function parseOrNaN(text: string): number {
  return parseDecimal(text) ?? Number.NaN;
}

function itemNumbers(item: DraftItem): TemplateItemInput {
  return {
    targetSets: parseOrNaN(item.targetSets),
    repMin: parseOrNaN(item.repMin),
    repMax: parseOrNaN(item.repMax),
    loadStepKg: parseOrNaN(item.loadStepKg),
    restSeconds: parseOrNaN(item.restSeconds),
  };
}

type EditorData = {
  exercises: ExerciseRow[];
  name: string;
  focus: Focus;
  items: DraftItem[];
};

// Carrega o catálogo e, na edição, a ficha. Devolve null quando a ficha não existe mais.
async function loadEditorData(templateId: string | null): Promise<EditorData | null> {
  const [exercises, templates] = await Promise.all([
    listExercises(),
    templateId ? listTemplates() : Promise.resolve([] as Template[]),
  ]);
  if (!templateId) {
    return { exercises, name: '', focus: 'superior', items: [] };
  }

  const template = templates.find((row) => row.id === templateId);
  if (!template) {
    return null;
  }
  const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  return {
    exercises,
    name: template.name,
    focus: template.focus,
    items: template.items.map((item) => {
      const exercise = exerciseById.get(item.exercise_id);
      return {
        key: newKey(),
        exerciseId: item.exercise_id,
        exerciseName: exercise?.name ?? 'Exercício removido do catálogo',
        muscleGroup: exercise?.muscle_group ?? '',
        targetSets: String(item.target_sets),
        repMin: String(item.rep_min),
        repMax: String(item.rep_max),
        loadStepKg: String(item.load_step_kg),
        restSeconds: String(item.rest_seconds),
        errors: {},
      };
    }),
  };
}

export function TemplateEditor({ templateId, onDone }: Props) {
  const colors = useTheme();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [exercises, setExercises] = useState<ExerciseRow[]>([]);
  const [name, setName] = useState('');
  const [focus, setFocus] = useState<Focus>('superior');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  // setState só nos callbacks da promise. Trocar reloadKey recarrega o editor.
  useEffect(() => {
    let active = true;
    loadEditorData(templateId).then(
      (loaded) => {
        if (!active) {
          return;
        }
        if (!loaded) {
          setStatus('error');
          return;
        }
        setExercises(loaded.exercises);
        setName(loaded.name);
        setFocus(loaded.focus);
        setItems(loaded.items);
        setStatus('ready');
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
  }, [templateId, reloadKey]);

  function addExercise(exercise: ExerciseRow) {
    setItems((current) => [
      ...current,
      {
        key: newKey(),
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        muscleGroup: exercise.muscle_group,
        ...DEFAULT_ITEM,
        errors: {},
      },
    ]);
    setPickerOpen(false);
  }

  function updateItem(key: string, field: ItemField, text: string) {
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, [field]: text, errors: { ...item.errors, [field]: undefined } } : item,
      ),
    );
  }

  function removeItem(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function handleNameChange(text: string) {
    setName(text);
    setNameError(undefined);
  }

  async function handleSave() {
    const trimmedName = name.trim();
    const newNameError = trimmedName === '' ? REQUIRED_TEXT : undefined;

    // Valida cada Item e guarda os erros no próprio Item. Os textos digitados permanecem.
    const checkedItems = items.map((item) => {
      const result = validateTemplateItem(itemNumbers(item));
      return {
        ...item,
        errors: result.ok ? {} : (result.errors as Partial<Record<ItemField, string>>),
      };
    });

    setNameError(newNameError);
    setItems(checkedItems);
    setMessage(null);

    const hasItemError = checkedItems.some((item) => Object.keys(item.errors).length > 0);
    if (newNameError || hasItemError) {
      return;
    }

    const draft: TemplateDraft = {
      id: templateId,
      name: trimmedName,
      focus,
      items: items.map(
        (item, position): TemplateDraftItem => ({
          exerciseId: item.exerciseId,
          position,
          ...itemNumbers(item),
        }),
      ),
    };

    setSaving(true);
    try {
      await saveTemplate(draft);
      onDone();
    } catch {
      setMessage(GENERIC_SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete(id: string) {
    setSaving(true);
    setMessage(null);
    try {
      await deleteTemplate(id);
      onDone();
    } catch {
      setMessage(GENERIC_ACTION_ERROR);
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!templateId) {
      return;
    }
    Alert.alert(
      'Excluir ficha',
      'As sessões já registradas continuam no histórico, sem ficha associada.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => void confirmDelete(templateId) },
      ],
    );
  }

  if (status === 'loading') {
    return <ActivityIndicator color={colors.text} style={styles.loader} />;
  }

  if (status === 'error') {
    return (
      <LoadError
        message={GENERIC_LOAD_ERROR}
        onRetry={() => {
          setStatus('loading');
          setReloadKey((key) => key + 1);
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <TextField
            label="Nome da ficha"
            placeholder="Ex.: Superior A"
            value={name}
            onChangeText={handleNameChange}
            error={nameError}
            editable={!saving}
          />
          <OptionGroup
            label="Foco"
            options={FOCUS_OPTIONS}
            value={focus}
            onChange={(value) => value !== null && setFocus(value)}
            disabled={saving}
          />
        </Card>

        {items.length === 0 ? <MutedText>Nenhum exercício adicionado.</MutedText> : null}

        {items.map((item, index) => (
          <Card key={item.key} title={`${index + 1}. ${item.exerciseName}`}>
            {item.muscleGroup ? <MutedText>{muscleGroupLabel(item.muscleGroup)}</MutedText> : null}
            <TextField
              label="Séries (meta)"
              value={item.targetSets}
              onChangeText={(text) => updateItem(item.key, 'targetSets', text)}
              error={item.errors.targetSets}
              keyboardType="number-pad"
              editable={!saving}
            />
            <TextField
              label="Repetições mínimas"
              value={item.repMin}
              onChangeText={(text) => updateItem(item.key, 'repMin', text)}
              error={item.errors.repMin}
              keyboardType="number-pad"
              editable={!saving}
            />
            <TextField
              label="Repetições máximas"
              value={item.repMax}
              onChangeText={(text) => updateItem(item.key, 'repMax', text)}
              error={item.errors.repMax}
              keyboardType="number-pad"
              editable={!saving}
            />
            <TextField
              label="Incremento de carga (kg)"
              hint="De 0,25 a 20 kg"
              value={item.loadStepKg}
              onChangeText={(text) => updateItem(item.key, 'loadStepKg', text)}
              error={item.errors.loadStepKg}
              keyboardType="decimal-pad"
              editable={!saving}
            />
            <TextField
              label="Descanso (segundos)"
              value={item.restSeconds}
              onChangeText={(text) => updateItem(item.key, 'restSeconds', text)}
              error={item.errors.restSeconds}
              keyboardType="number-pad"
              editable={!saving}
            />
            <ActionButton
              label="Remover exercício"
              tone="danger"
              disabled={saving}
              onPress={() => removeItem(item.key)}
            />
          </Card>
        ))}

        <ActionButton label="Adicionar exercício" tone="secondary" disabled={saving} onPress={() => setPickerOpen(true)} />

        {message ? <StatusText tone="error">{message}</StatusText> : null}

        <ActionButton label="Salvar ficha" busy={saving} onPress={() => void handleSave()} />
        {templateId ? (
          <ActionButton label="Excluir ficha" tone="danger" disabled={saving} onPress={handleDelete} />
        ) : null}
      </ScrollView>

      <ExercisePicker
        visible={pickerOpen}
        exercises={exercises}
        onSelect={addExercise}
        onClose={() => setPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  loader: {
    marginTop: Spacing.four,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
});
