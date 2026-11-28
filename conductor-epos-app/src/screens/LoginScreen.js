import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Header from '../components/Header';
import PrimaryButton from '../components/PrimaryButton';
import { colors } from '../utils/constants';
import { login } from '../services/authService';
import { validateLogin } from '../utils/validators';

export default function LoginScreen({ onAuthenticated }) {
  const [staffId, setStaffId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const validationError = validateLogin(staffId, pin);
    if (validationError) return setError(validationError);
    setBusy(true); setError('');
    try { onAuthenticated(await login(staffId, pin)); } catch (loginError) { setError(loginError.message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.mark}><Text style={styles.brand}>SMARTBUS</Text><Text style={styles.kicker}>CONDUCTOR E-POS</Text></View>
      <View style={styles.panel}>
        <Header title="Sign in" subtitle="Use your conductor staff credentials" tone="ink" />
        <TextInput autoCapitalize="characters" autoCorrect={false} placeholder="STAFF ID" placeholderTextColor={colors.muted} value={staffId} onChangeText={setStaffId} style={styles.input} />
        <TextInput placeholder="PIN" placeholderTextColor={colors.muted} secureTextEntry value={pin} onChangeText={setPin} style={styles.input} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton label={busy ? 'SIGNING IN…' : 'ENTER TERMINAL'} onPress={submit} disabled={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EDF2F1', justifyContent: 'center', padding: 20, gap: 24 },
  mark: { borderLeftWidth: 4, borderLeftColor: colors.header, paddingLeft: 14 },
  brand: { color: colors.header, fontSize: 30, lineHeight: 36, fontWeight: '900', letterSpacing: 2 },
  kicker: { color: colors.green, fontSize: 12, lineHeight: 16, fontWeight: '900', letterSpacing: 1.4 },
  panel: { backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 20, gap: 14 },
  input: { minHeight: 58, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, color: colors.ink, paddingHorizontal: 14, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  error: { color: colors.red, fontSize: 14, fontWeight: '700' },
});