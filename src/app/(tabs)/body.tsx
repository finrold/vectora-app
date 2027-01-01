import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TextField } from '@/components/form-field';
import { OptionGroup, type Option } from '@/components/option-group';
import { STATUS_COLORS } from '@/constants/status-colors';
import { Spacing } from '@/constants/theme';
import {
    emptyMeasurementForm,
    isoToBrDate,
    validateMeasurementForm,
    validateProfileForm,
    type MeasurementFormInput,
    type MeasurementSource,
    type ProfileFormInput,
    type ProfilePayload,
} from '@/domain/body-forms';
import { bmi, bmr, movingAverage7d, suggestedProteinG, type Goal, type Sex } from '@/domain/metrics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import {
    fetchMeasurements,
    fetchProfile,
    insertMeasurement,
    upsertProfile,
    type BodyMeasurementRow,
} from '@/lib/body-repository';
import { useSessionStore } from '@/lib/session-store';
import { supabase } from '@/lib/supabase';

type LoadStatus = 'loading' | 'ready' | 'error';
type Attempt<T> = { ok: true; value: T } | { ok: false };

// Executa uma busca e devolve o resultado sem lançar. Os setState ficam nos callbacks, fora do efeito.
async function attempt<T>(task: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await task() };
  } catch {
    return { ok: false };
  }
}
type Message = { tone: 'success' | 'error'; text: string };
type ProfileErrors = Partial<Record<keyof ProfileFormInput, string>>;
type MeasurementErrors = Partial<Record<keyof MeasurementFormInput, string>>;

const SEX_OPTIONS: Option<Sex>[] = [
  { value: 'M', label: 'M' },
  { value: 'F', label: 'F' },
];

const GOAL_OPTIONS: Option<Goal>[] = [
  { value: 'recomposicao', label: 'Recomposição' },
  { value: 'cutting', label: 'Cutting' },
  { value: 'bulking', label: 'Bulking' },
];

const SOURCE_OPTIONS: Option<MeasurementSource>[] = [
  { value: 'balanca', label: 'Balança' },
  { value: 'bioimpedancia', label: 'Bioimpedância' },
];

const LOAD_ERROR_TEXT = 'Não foi possível carregar seus dados.';
const PROFILE_LOAD_ERROR_TEXT = 'Não foi possível carregar o perfil.';
const HISTORY_LOAD_ERROR_TEXT = 'Não foi possível carregar o histórico.';
const SUMMARY_HINT_TEXT =
  'Informe altura, sexo e data de nascimento no perfil e registre uma medição para ver os cálculos.';

// Data local em YYYY-MM-DD. toISOString usaria UTC e erraria a data do dia à noite no Brasil.
function localTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function emptyProfileForm(): ProfileFormInput {
  return {
    displayName: '',
    sex: null,
    birthDate: '',
    heightCm: '',
    goal: 'recomposicao',
    dailyKcalTarget: '',
    dailyProteinTargetG: '',
  };
}

function numberToText(value: number | null): string {
  return value === null ? '' : String(value);
}

function profileToForm(profile: ProfilePayload | null): ProfileFormInput {
  if (!profile) {
    return emptyProfileForm();
  }
  return {
    displayName: profile.display_name,
    sex: profile.sex,
    birthDate: profile.birth_date ? isoToBrDate(profile.birth_date) : '',
    heightCm: numberToText(profile.height_cm),
    goal: profile.goal,
    dailyKcalTarget: numberToText(profile.daily_kcal_target),
    dailyProteinTargetG: numberToText(profile.daily_protein_target_g),
  };
}

function formatDecimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const colors = useTheme();

  return (
    <View style={[styles.section, { backgroundColor: colors.backgroundElement }]}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

// Cor de erro ou sucesso pelo tema ativo, com contraste mínimo de 4,5:1 contra o fundo da seção.
function StatusText({ tone, children }: { tone: 'success' | 'error'; children: ReactNode }) {
  const scheme = useColorScheme();
  const palette = STATUS_COLORS[scheme === 'dark' ? 'dark' : 'light'];
  return (
    <Text style={[styles.statusText, { color: tone === 'error' ? palette.error : palette.success }]}>
      {children}
    </Text>
  );
}

function MessageText({ message }: { message: Message | null }) {
  if (!message) {
    return null;
  }
  return <StatusText tone={message.tone}>{message.text}</StatusText>;
}

export default function BodyScreen() {
  const colors = useTheme();
  const userId = useSessionStore((state) => state.session?.user.id ?? null);

  const [profileStatus, setProfileStatus] = useState<LoadStatus>('loading');
  const [historyStatus, setHistoryStatus] = useState<LoadStatus>('loading');
  const [savedProfile, setSavedProfile] = useState<ProfilePayload | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurementRow[]>([]);

  const [profileForm, setProfileForm] = useState<ProfileFormInput>(emptyProfileForm);
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});
  const [profileMessage, setProfileMessage] = useState<Message | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [measurementForm, setMeasurementForm] = useState<MeasurementFormInput>(() =>
    emptyMeasurementForm(localTodayIso()),
  );
  const [measurementErrors, setMeasurementErrors] = useState<MeasurementErrors>({});
  const [measurementMessage, setMeasurementMessage] = useState<Message | null>(null);
  const [savingMeasurement, setSavingMeasurement] = useState(false);

  // Aplica o resultado de cada busca. Só o histórico é recarregado após registrar uma medição:
  // recarregar o perfil apagaria o formulário de perfil que o usuário está editando.
  const applyProfile = useCallback((result: Attempt<ProfilePayload | null>) => {
    if (result.ok) {
      setSavedProfile(result.value);
      setProfileForm(profileToForm(result.value));
      setProfileStatus('ready');
    } else {
      setProfileStatus('error');
    }
  }, []);

  const applyHistory = useCallback((result: Attempt<BodyMeasurementRow[]>) => {
    if (result.ok) {
      setMeasurements(result.value);
      setHistoryStatus('ready');
    } else {
      setHistoryStatus('error');
    }
  }, []);

  function retryLoad(id: string) {
    setProfileStatus('loading');
    setHistoryStatus('loading');
    void attempt(() => fetchProfile(id)).then(applyProfile);
    void attempt(() => fetchMeasurements(id)).then(applyHistory);
  }

  useEffect(() => {
    if (userId) {
      void attempt(() => fetchProfile(userId)).then(applyProfile);
      void attempt(() => fetchMeasurements(userId)).then(applyHistory);
    }
  }, [userId, applyProfile, applyHistory]);

  function setProfileField<K extends keyof ProfileFormInput>(key: K, value: ProfileFormInput[K]) {
    setProfileForm((current) => ({ ...current, [key]: value }));
    setProfileErrors((current) => ({ ...current, [key]: undefined }));
  }

  function setMeasurementField<K extends keyof MeasurementFormInput>(
    key: K,
    value: MeasurementFormInput[K],
  ) {
    setMeasurementForm((current) => ({ ...current, [key]: value }));
    setMeasurementErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSaveProfile() {
    if (!userId) {
      return;
    }
    const result = validateProfileForm(profileForm, localTodayIso());
    if (!result.ok) {
      setProfileErrors(result.errors);
      setProfileMessage(null);
      return;
    }

    setProfileErrors({});
    setProfileMessage(null);
    setSavingProfile(true);
    try {
      await upsertProfile(userId, result.value);
      setSavedProfile(result.value);
      setProfileMessage({ tone: 'success', text: 'Perfil salvo.' });
    } catch {
      setProfileMessage({
        tone: 'error',
        text: 'Não foi possível salvar o perfil. Os valores digitados foram mantidos.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveMeasurement() {
    if (!userId) {
      return;
    }
    const today = localTodayIso();
    const result = validateMeasurementForm(measurementForm, today);
    if (!result.ok) {
      setMeasurementErrors(result.errors);
      setMeasurementMessage(null);
      return;
    }

    setMeasurementErrors({});
    setMeasurementMessage(null);
    setSavingMeasurement(true);
    try {
      await insertMeasurement(userId, result.value);
      setMeasurementForm(emptyMeasurementForm(today));
      setMeasurementMessage({ tone: 'success', text: 'Medição registrada.' });
      setHistoryStatus('loading');
      applyHistory(await attempt(() => fetchMeasurements(userId)));
    } catch {
      setMeasurementMessage({
        tone: 'error',
        text: 'Não foi possível registrar a medição. Os valores digitados foram mantidos.',
      });
    } finally {
      setSavingMeasurement(false);
    }
  }

  // Sem Session, o guard do layout raiz leva ao login.
  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  const today = localTodayIso();
  const latest = measurements[0] ?? null;
  const heightCm = savedProfile?.height_cm ?? null;

  const bmiValue = latest && heightCm !== null ? bmi(latest.weight_kg, heightCm) : null;
  const bmrValue =
    latest && savedProfile && heightCm !== null
      ? bmr({
          weightKg: latest.weight_kg,
          heightCm,
          sex: savedProfile.sex,
          birthDate: savedProfile.birth_date,
          referenceDate: today,
        })
      : null;
  const suggestedProtein = latest ? suggestedProteinG(latest.weight_kg, profileForm.goal) : null;

  const averageByDate = useMemo(
    () =>
      new Map<string, number>(
        movingAverage7d(
          measurements.map((row) => ({ date: row.measured_at, weightKg: row.weight_kg })),
        ).map((point) => [point.date, point.value]),
      ),
    [measurements],
  );

  const isLoading = profileStatus === 'loading' || historyStatus === 'loading';
  const hasLoadError = profileStatus === 'error' || historyStatus === 'error';
  const summaryIncomplete = bmiValue === null || bmrValue === null || suggestedProtein === null;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.text }]}>Corpo</Text>

          {hasLoadError && userId && (
            <View style={[styles.section, { backgroundColor: colors.backgroundElement }]}>
              <StatusText tone="error">{LOAD_ERROR_TEXT}</StatusText>
              <Pressable
                accessibilityRole="button"
                onPress={() => retryLoad(userId)}
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: colors.text, opacity: pressed ? 0.6 : 1 },
                ]}>
                <Text style={[styles.buttonLabel, { color: colors.background }]}>
                  Tentar novamente
                </Text>
              </Pressable>
            </View>
          )}

          <Section title="Resumo">
            {isLoading ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <>
                <View style={styles.row}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>IMC</Text>
                  <Text style={[styles.value, { color: colors.text }]}>
                    {bmiValue === null ? '—' : formatDecimal(bmiValue, 1)}
                  </Text>
                </View>
                <View style={styles.row}>
                  <View style={styles.labelGroup}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      Taxa Metabólica Basal (TMB)
                    </Text>
                    <Text style={[styles.hint, { color: colors.textSecondary }]}>
                      kcal gastas em repouso/dia
                    </Text>
                  </View>
                  <Text style={[styles.value, { color: colors.text }]}>
                    {bmrValue === null ? '—' : `${Math.round(bmrValue)} kcal/dia`}
                  </Text>
                </View>
                <View style={styles.row}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    Proteína sugerida
                  </Text>
                  <View style={styles.rowEnd}>
                    <Text style={[styles.value, { color: colors.text }]}>
                      {suggestedProtein === null ? '—' : `${suggestedProtein} g/dia`}
                    </Text>
                    {suggestedProtein !== null && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setProfileField('dailyProteinTargetG', String(suggestedProtein))}
                        style={({ pressed }) => [
                          styles.smallButton,
                          { backgroundColor: colors.backgroundSelected, opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Text style={[styles.smallButtonLabel, { color: colors.text }]}>
                          Usar sugestão
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
                {summaryIncomplete && (
                  <Text style={[styles.hint, { color: colors.textSecondary }]}>{SUMMARY_HINT_TEXT}</Text>
                )}
              </>
            )}
          </Section>

          <Section title="Perfil">
            {profileStatus === 'loading' ? (
              <ActivityIndicator color={colors.text} />
            ) : profileStatus === 'error' ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {PROFILE_LOAD_ERROR_TEXT}
              </Text>
            ) : (
              <>
                <TextField
                  label="Nome"
                  value={profileForm.displayName}
                  onChangeText={(text) => setProfileField('displayName', text)}
                  error={profileErrors.displayName}
                  autoCapitalize="words"
                  editable={!savingProfile}
                />
                <OptionGroup
                  label="Sexo"
                  options={SEX_OPTIONS}
                  value={profileForm.sex}
                  onChange={(value) => setProfileField('sex', value)}
                  clearable
                  disabled={savingProfile}
                />
                <TextField
                  label="Data de nascimento (DD-MM-AAAA)"
                  value={profileForm.birthDate}
                  onChangeText={(text) => setProfileField('birthDate', text)}
                  error={profileErrors.birthDate}
                  placeholder="31-05-1990"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!savingProfile}
                />
                <TextField
                  label="Altura (cm)"
                  value={profileForm.heightCm}
                  onChangeText={(text) => setProfileField('heightCm', text)}
                  error={profileErrors.heightCm}
                  keyboardType="decimal-pad"
                  editable={!savingProfile}
                />
                <OptionGroup
                  label="Objetivo"
                  options={GOAL_OPTIONS}
                  value={profileForm.goal}
                  onChange={(value) => value !== null && setProfileField('goal', value)}
                  disabled={savingProfile}
                />
                <TextField
                  label="Meta diária de calorias (kcal)"
                  value={profileForm.dailyKcalTarget}
                  onChangeText={(text) => setProfileField('dailyKcalTarget', text)}
                  error={profileErrors.dailyKcalTarget}
                  keyboardType="number-pad"
                  editable={!savingProfile}
                />
                <TextField
                  label="Meta diária de proteína (g)"
                  value={profileForm.dailyProteinTargetG}
                  onChangeText={(text) => setProfileField('dailyProteinTargetG', text)}
                  error={profileErrors.dailyProteinTargetG}
                  keyboardType="number-pad"
                  editable={!savingProfile}
                />
                <MessageText message={profileMessage} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: savingProfile, busy: savingProfile }}
                  disabled={savingProfile}
                  onPress={handleSaveProfile}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: colors.text, opacity: savingProfile || pressed ? 0.6 : 1 },
                  ]}>
                  {savingProfile ? (
                    <ActivityIndicator color={colors.background} />
                  ) : (
                    <Text style={[styles.buttonLabel, { color: colors.background }]}>
                      Salvar perfil
                    </Text>
                  )}
                </Pressable>
              </>
            )}
          </Section>

          <Section title="Nova medição">
            <TextField
              label="Data (DD-MM-AAAA)"
              value={measurementForm.measuredAt}
              onChangeText={(text) => setMeasurementField('measuredAt', text)}
              error={measurementErrors.measuredAt}
              placeholder={isoToBrDate(today)}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!savingMeasurement}
            />
            <TextField
              label="Peso (kg)"
              value={measurementForm.weightKg}
              onChangeText={(text) => setMeasurementField('weightKg', text)}
              error={measurementErrors.weightKg}
              keyboardType="decimal-pad"
              editable={!savingMeasurement}
            />
            <TextField
              label="Cintura (cm)"
              value={measurementForm.waistCm}
              onChangeText={(text) => setMeasurementField('waistCm', text)}
              error={measurementErrors.waistCm}
              keyboardType="decimal-pad"
              editable={!savingMeasurement}
            />
            <TextField
              label="Gordura corporal (%)"
              value={measurementForm.bodyFatPct}
              onChangeText={(text) => setMeasurementField('bodyFatPct', text)}
              error={measurementErrors.bodyFatPct}
              keyboardType="decimal-pad"
              editable={!savingMeasurement}
            />
            <TextField
              label="Massa magra (kg)"
              value={measurementForm.leanMassKg}
              onChangeText={(text) => setMeasurementField('leanMassKg', text)}
              error={measurementErrors.leanMassKg}
              keyboardType="decimal-pad"
              editable={!savingMeasurement}
            />
            <TextField
              label="Gordura visceral"
              value={measurementForm.visceralFat}
              onChangeText={(text) => setMeasurementField('visceralFat', text)}
              error={measurementErrors.visceralFat}
              keyboardType="decimal-pad"
              editable={!savingMeasurement}
            />
            <TextField
              label="Taxa Metabólica Basal (TMB) (kcal/dia)"
              hint="kcal gastas em repouso/dia"
              value={measurementForm.bmrKcal}
              onChangeText={(text) => setMeasurementField('bmrKcal', text)}
              error={measurementErrors.bmrKcal}
              keyboardType="number-pad"
              editable={!savingMeasurement}
            />
            <OptionGroup
              label="Fonte"
              options={SOURCE_OPTIONS}
              value={measurementForm.source}
              onChange={(value) => value !== null && setMeasurementField('source', value)}
              disabled={savingMeasurement}
            />
            <TextField
              label="Observações"
              value={measurementForm.notes}
              onChangeText={(text) => setMeasurementField('notes', text)}
              multiline
              editable={!savingMeasurement}
            />
            <MessageText message={measurementMessage} />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: savingMeasurement, busy: savingMeasurement }}
              disabled={savingMeasurement}
              onPress={handleSaveMeasurement}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.text, opacity: savingMeasurement || pressed ? 0.6 : 1 },
              ]}>
              {savingMeasurement ? (
                <ActivityIndicator color={colors.background} />
              ) : (
                <Text style={[styles.buttonLabel, { color: colors.background }]}>
                  Registrar medição
                </Text>
              )}
            </Pressable>
          </Section>

          <Section title="Histórico">
            {historyStatus === 'loading' ? (
              <ActivityIndicator color={colors.text} />
            ) : historyStatus === 'error' ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {HISTORY_LOAD_ERROR_TEXT}
              </Text>
            ) : measurements.length === 0 ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Nenhuma medição registrada
              </Text>
            ) : (
              measurements.map((row) => {
                const average = averageByDate.get(row.measured_at);
                return (
                  <View key={row.id} style={[styles.historyItem, { borderColor: colors.backgroundSelected }]}>
                    <Text style={[styles.historyDate, { color: colors.text }]}>
                      {isoToBrDate(row.measured_at)}
                    </Text>
                    <Text style={[styles.hint, { color: colors.textSecondary }]}>
                      Peso {formatDecimal(row.weight_kg, 1)} kg
                      {average === undefined ? '' : ` · Média 7 dias ${formatDecimal(average, 1)} kg`}
                      {row.waist_cm === null ? '' : ` · Cintura ${formatDecimal(row.waist_cm, 1)} cm`}
                    </Text>
                  </View>
                );
              })
            )}
          </Section>

          <Pressable
            accessibilityRole="button"
            onPress={handleSignOut}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: colors.backgroundElement, opacity: pressed ? 0.6 : 1 },
            ]}>
            <Text style={[styles.buttonLabel, { color: colors.text }]}>Sair</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  rowEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    fontSize: 15,
  },
  value: {
    fontSize: 16,
    fontWeight: '600',
  },
  hint: {
    fontSize: 14,
  },
  statusText: {
    fontSize: 15,
  },
  labelGroup: {
    flexShrink: 1,
    gap: Spacing.half,
  },
  button: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  smallButton: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  smallButtonLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  historyItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
    gap: Spacing.half,
  },
  historyDate: {
    fontSize: 15,
    fontWeight: '600',
  },
});
