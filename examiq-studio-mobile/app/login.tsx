import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';
import { serverClient } from '@/services/api/serverClient';

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (mode === 'register') {
        await serverClient.register(name, email, password);
      } else {
        await serverClient.login(email, password);
      }
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err?.message || 'Unable to continue. Check your credentials and connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Brand Header */}
          <View style={styles.brandSection}>
            <Image
              source={require('../assets/logo.jpg')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={[styles.appName, { color: colors.text }]}>GK Quiz Studio</Text>
          </View>

          {/* Login / Register Card */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </Text>

            {error && (
              <View style={[styles.errorBox, { backgroundColor: colors.error + '14', borderColor: colors.error }]}>
                <Ionicons name="alert-circle" size={16} color={colors.error} />
                <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
              </View>
            )}

            {mode === 'register' && (
              <>
                <Text style={[styles.label, { color: colors.text }]}>Full Name</Text>
                <View style={[styles.inputWrap, { backgroundColor: colors.surfaceContainer, borderColor: colors.border }]}>
                  <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="Your name"
                    placeholderTextColor={colors.textSecondary}
                    value={name}
                    onChangeText={setName}
                  />
                </View>
              </>
            )}

            <Text style={[styles.label, { color: colors.text }]}>Email</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.surfaceContainer, borderColor: colors.border }]}>
              <Ionicons name="mail-outline" size={18} color={colors.textSecondary} />
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="demo@xyz.com"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Password</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.surfaceContainer, borderColor: colors.border }]}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} />
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="Enter password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.loginBtn, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name={mode === 'login' ? 'log-in-outline' : 'person-add-outline'} size={20} color="#FFF" />
              )}
              <Text style={styles.loginBtnText}>
                {loading
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Toggle Sign In / Register */}
          <View style={[styles.registerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.registerTitleRow}>
              <Text style={[styles.registerTitle, { color: colors.text }]}>
                {mode === 'login' ? 'New to GK Quiz Studio?' : 'Already have an account?'}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.registerBtnDisabled, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
              onPress={() => {
                setError(null);
                setMode((m) => (m === 'login' ? 'register' : 'login'));
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name={mode === 'login' ? 'person-add-outline' : 'log-in-outline'}
                size={16}
                color={colors.primary}
              />
              <Text style={[styles.registerBtnDisabledText, { color: colors.primary }]}>
                {mode === 'login' ? 'Register New User' : 'Back to Sign In'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 18,
  },
  brandSection: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  logo: {
    width: 130,
    height: 130,
    borderRadius: 36,
  },
  appName: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  card: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
  },
  input: {
    flex: 1,
    fontSize: 14,
  },
  loginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 10,
  },
  loginBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  registerCard: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  registerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  registerTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  comingSoonPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  comingSoonText: {
    color: '#92400E',
    fontSize: 10,
    fontWeight: '800',
  },
  registerBtnDisabled: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    opacity: 0.65,
  },
  registerBtnDisabledText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
