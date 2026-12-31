import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

const ERROR_COLOR = '#C62828';

type FieldErrors = { email?: string; password?: string };

function messageForSignInError(error: AuthError): string {
  if (isAuthRetryableFetchError(error)) {
    return 'Sem conexão. Tente novamente';
  }
  if (error.code === 'invalid_credentials') {
    return 'E-mail ou senha incorretos';
  }
  return 'Não foi possível entrar. Tente novamente';
}

export default function LoginScreen() {
  const colors = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit() {
    const trimmedEmail = email.trim();
    const nextFieldErrors: FieldErrors = {};
    if (!trimmedEmail) {
      nextFieldErrors.email = 'Campo obrigatório';
    }
    if (!password) {
      nextFieldErrors.password = 'Campo obrigatório';
    }

    setFieldErrors(nextFieldErrors);
    setFormError(null);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });
    setLoading(false);

    // Em sucesso, a Session muda no store e o guard do layout raiz abre (tabs).
    if (error) {
      setFormError(messageForSignInError(error));
    }
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Entrar</Text>

      <View style={styles.field}>
        <TextInput
          accessibilityLabel="E-mail"
          placeholder="E-mail"
          placeholderTextColor={colors.textSecondary}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          editable={!loading}
          style={[styles.input, { color: colors.text, backgroundColor: colors.backgroundElement }]}
        />
        {fieldErrors.email && <Text style={styles.fieldError}>{fieldErrors.email}</Text>}
      </View>

      <View style={styles.field}>
        <TextInput
          accessibilityLabel="Senha"
          placeholder="Senha"
          placeholderTextColor={colors.textSecondary}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          editable={!loading}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
          style={[styles.input, { color: colors.text, backgroundColor: colors.backgroundElement }]}
        />
        {fieldErrors.password && <Text style={styles.fieldError}>{fieldErrors.password}</Text>}
      </View>

      {formError && <Text style={styles.formError}>{formError}</Text>}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: loading, busy: loading }}
        disabled={loading}
        onPress={handleSubmit}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.text, opacity: loading || pressed ? 0.6 : 1 },
        ]}>
        {loading ? (
          <ActivityIndicator color={colors.background} />
        ) : (
          <Text style={[styles.buttonLabel, { color: colors.background }]}>Entrar</Text>
        )}
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: Spacing.two,
  },
  field: {
    gap: Spacing.half,
  },
  input: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  fieldError: {
    color: ERROR_COLOR,
    fontSize: 14,
  },
  formError: {
    color: ERROR_COLOR,
    fontSize: 15,
  },
  button: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
});
