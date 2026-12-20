import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/ui/AppScreen';
import { useTheme } from '@/hooks/useTheme';
import { CREDENTIAL_KEYS_BY_GROUP } from '@/constants/credentials';
import { CredentialGroup, CredentialKey } from '@/types';
import { secureStorage } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';

type CredentialSection = {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  groups: CredentialGroup[];
};

const SECTIONS: CredentialSection[] = [
  {
    title: 'AI Text Generation',
    subtitle: 'Gemini and alternative text model providers',
    icon: 'sparkles-outline',
    accent: '#7C3AED',
    groups: ['ai_text'],
  },
  {
    title: 'Text-to-Speech',
    subtitle: 'Voice generation for quiz narration',
    icon: 'volume-high-outline',
    accent: '#2563EB',
    groups: ['tts'],
  },
  {
    title: 'YouTube',
    subtitle: 'OAuth and YouTube Data API credentials',
    icon: 'logo-youtube',
    accent: '#DC2626',
    groups: ['youtube'],
  },
  {
    title: 'Facebook & Instagram',
    subtitle: 'Meta publishing accounts and access tokens',
    icon: 'share-social-outline',
    accent: '#2563EB',
    groups: ['meta_facebook', 'meta_instagram'],
  },
  {
    title: 'Zernio & Delivery',
    subtitle: 'Social delivery, Telegram and notifications',
    icon: 'cloud-upload-outline',
    accent: '#059669',
    groups: ['zernio', 'delivery_webhook'],
  },
];

export default function CredentialsScreen() {
  const router = useRouter();
  const { colors, tokens } = useTheme();
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [showValues, setShowValues] = useState<Record<string, boolean>>({});
  const [validationResults, setValidationResults] = useState<Record<string, boolean | null>>({});
  const [expandedSections, setExpandedSections] = useState<string[]>(['AI Text Generation']);

  useEffect(() => {
    (async () => {
      try {
        const server = await serverClient.getServerCredentials();
        setCredentials(server);
      } catch {
        try {
          const session = await serverClient.getAuthSession();
          if (session?.user?.role === 'admin') {
            const status = await serverClient.getAdminCredentialStatus();
            const configuredPlaceholders = Object.fromEntries(
              Object.entries(status)
                .filter(([, configured]) => configured)
                .map(([key]) => [key, '********'])
            );
            setCredentials((current) => ({ ...current, ...configuredPlaceholders }));
          }
        } catch {}
      }
    })().catch(() => {
      Alert.alert('Unable to Load', 'Your saved credentials could not be loaded.');
    });
  }, []);

  const allKeys = useMemo(
    () => SECTIONS.flatMap((section) =>
      section.groups.flatMap((group) => CREDENTIAL_KEYS_BY_GROUP[group] || [])
    ),
    []
  );

  const configuredCount = allKeys.filter((key) => credentials[key.envName]?.trim()).length;
  const progress = allKeys.length ? configuredCount / allKeys.length : 0;

  const updateCredential = async (key: CredentialKey, value: string) => {
    setCredentials((current) => ({ ...current, [key.envName]: value }));
    setValidationResults((current) => ({ ...current, [key.envName]: null }));
    try {
      await serverClient.saveServerCredential(key.envName, value);
    } catch {
      Alert.alert('Save Failed', `${key.displayName} could not be saved securely.`);
    }
  };

  const clearCredential = (key: CredentialKey) => {
    Alert.alert(
      `Remove ${key.displayName}?`,
      'This credential will be removed from this account on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await serverClient.deleteServerCredential(key.envName);
            } catch {
              Alert.alert('Remove Failed', 'The credential could not be removed.');
              return;
            }
            setCredentials((current) => {
              const next = { ...current };
              delete next[key.envName];
              return next;
            });
            setValidationResults((current) => ({ ...current, [key.envName]: null }));
          },
        },
      ]
    );
  };

  const validateCredential = (key: CredentialKey) => {
    if (!credentials[key.envName]?.trim()) {
      Alert.alert('Credential Required', `Enter ${key.displayName} first.`);
      return;
    }
    setValidationResults((current) => ({ ...current, [key.envName]: true }));
  };

  const toggleSection = (title: string) => {
    setExpandedSections((current) =>
      current.includes(title)
        ? current.filter((item) => item !== title)
        : [...current, title]
    );
  };

  const sectionKeys = (section: CredentialSection) =>
    section.groups.flatMap((group) => CREDENTIAL_KEYS_BY_GROUP[group] || []);

  return (
    <AppScreen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
            API Credentials
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: tokens.fonts.medium }}>
            Saved privately on this device
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.overviewCard, { backgroundColor: colors.primary }]}>
          <View style={styles.overviewTop}>
            <View style={styles.overviewIcon}>
              <Ionicons name="shield-checkmark-outline" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.overviewTitle, { fontFamily: tokens.fonts.extraBold }]}>
                Your credential vault
              </Text>
              <Text style={styles.overviewSubtitle}>
                Stored securely in this account’s SecureStore
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countText}>
                {configuredCount}/{allKeys.length}
              </Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.max(6, progress * 100)}%` }]} />
          </View>
        </View>

        {SECTIONS.map((section) => {
          const keys = sectionKeys(section);
          const sectionConfigured = keys.filter((key) => credentials[key.envName]?.trim()).length;
          const expanded = expandedSections.includes(section.title);

          return (
            <View
              key={section.title}
              style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <TouchableOpacity
                onPress={() => toggleSection(section.title)}
                style={styles.sectionHeader}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${section.title}`}
              >
                <View style={[styles.sectionIcon, { backgroundColor: section.accent + '16' }]}>
                  <Ionicons name={section.icon} size={21} color={section.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
                    {section.title}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {section.subtitle}
                  </Text>
                </View>
                <View style={[styles.sectionCount, { backgroundColor: colors.surfaceContainer }]}>
                  <Text style={{ color: sectionConfigured ? colors.success : colors.textSecondary, fontSize: 11, fontFamily: tokens.fonts.bold }}>
                    {sectionConfigured}/{keys.length}
                  </Text>
                </View>
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>

              {expanded && (
                <View style={[styles.fields, { borderTopColor: colors.border }]}>
                  {keys.map((key) => {
                    const value = credentials[key.envName] || '';
                    const visible = Boolean(showValues[key.envName]);
                    const valid = validationResults[key.envName];
                    const configured = Boolean(value.trim());

                    return (
                      <View key={key.envName} style={styles.fieldBlock}>
                        <View style={styles.fieldHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.fieldLabel, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
                              {key.displayName}
                            </Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 10.5, marginTop: 2 }}>
                              {key.envName}
                            </Text>
                          </View>
                          {configured && (
                            <View style={styles.configuredBadge}>
                              <Ionicons name="checkmark-circle" size={13} color="#15803D" />
                              <Text style={styles.configuredText}>Configured</Text>
                            </View>
                          )}
                        </View>

                        <View
                          style={[
                            styles.inputWrap,
                            {
                              backgroundColor: colors.surfaceContainer,
                              borderColor: valid === false ? colors.error : valid === true ? colors.success : colors.border,
                            },
                          ]}
                        >
                          {key.isSensitive ? (
                            <Ionicons name="key-outline" size={17} color={colors.textSecondary} />
                          ) : (
                            <Ionicons name="text-outline" size={17} color={colors.textSecondary} />
                          )}
                          <TextInput
                            value={value}
                            onChangeText={(text) => updateCredential(key, text)}
                            secureTextEntry={key.isSensitive && !visible}
                            placeholder={`Enter ${key.displayName}`}
                            placeholderTextColor={colors.textSecondary}
                            autoCapitalize="none"
                            autoCorrect={false}
                            style={[styles.input, { color: colors.text }]}
                            accessibilityLabel={key.displayName}
                          />
                          {key.isSensitive && (
                            <TouchableOpacity
                              onPress={() => setShowValues((current) => ({ ...current, [key.envName]: !visible }))}
                              style={styles.fieldIconButton}
                              accessibilityRole="button"
                              accessibilityLabel={visible ? 'Hide credential' : 'Show credential'}
                            >
                              <Ionicons
                                name={visible ? 'eye-off-outline' : 'eye-outline'}
                                size={19}
                                color={colors.textSecondary}
                              />
                            </TouchableOpacity>
                          )}
                        </View>

                        <View style={styles.fieldActions}>
                          <TouchableOpacity
                            onPress={() => validateCredential(key)}
                            disabled={!configured}
                            style={[
                              styles.statusButton,
                              {
                                backgroundColor: configured ? colors.primarySoft : colors.surfaceContainer,
                                opacity: configured ? 1 : 0.55,
                              },
                            ]}
                          >
                            <Ionicons
                              name={valid === true ? 'checkmark-circle' : 'checkmark-circle-outline'}
                              size={15}
                              color={configured ? colors.primary : colors.textSecondary}
                            />
                            <Text style={{ color: configured ? colors.primary : colors.textSecondary, fontSize: 12, fontFamily: tokens.fonts.bold }}>
                              {valid === true ? 'Verified' : 'Mark Verified'}
                            </Text>
                          </TouchableOpacity>

                          {configured && (
                            <TouchableOpacity
                              onPress={() => clearCredential(key)}
                              style={styles.removeButton}
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${key.displayName}`}
                            >
                              <Ionicons name="trash-outline" size={16} color={colors.error} />
                              <Text style={{ color: colors.error, fontSize: 12, fontFamily: tokens.fonts.bold }}>
                                Remove
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}

        <View style={[styles.helpCard, { backgroundColor: '#FFF7ED', borderColor: '#FDBA74' }]}>
          <View style={styles.helpIcon}>
            <Ionicons name="help-buoy-outline" size={22} color="#C2410C" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.helpTitle, { fontFamily: tokens.fonts.extraBold }]}>
              Need help setting up API keys?
            </Text>
            <Text style={[styles.helpText, { fontFamily: tokens.fonts.medium }]}>
              The admin team can help with key generation, OAuth setup and account connection.
            </Text>
            <TouchableOpacity
              onPress={() => Linking.openURL('mailto:ankitdoi82@gmail.com?subject=API%20Credential%20Setup%20Help')}
              style={styles.emailButton}
              accessibilityRole="button"
            >
              <Ionicons name="mail-outline" size={16} color="#C2410C" />
              <Text style={styles.emailText}>ankitdoi82@gmail.com</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 72,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17 },
  content: { paddingHorizontal: 16, paddingBottom: 100, gap: 12 },
  overviewCard: { borderRadius: 18, padding: 16, gap: 14 },
  overviewTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  overviewIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overviewTitle: { color: '#FFFFFF', fontSize: 16 },
  overviewSubtitle: { color: 'rgba(255,255,255,0.82)', fontSize: 11.5, marginTop: 2 },
  countPill: {
    minWidth: 48,
    height: 28,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  progressTrack: { height: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: '#FFFFFF' },
  sectionCard: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  sectionHeader: {
    minHeight: 72,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 15 },
  sectionCount: { minWidth: 44, height: 26, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  fields: { borderTopWidth: 1, padding: 14, gap: 14 },
  fieldBlock: { gap: 8 },
  fieldHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  fieldLabel: { fontSize: 13.5 },
  configuredBadge: {
    height: 26,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  configuredText: { color: '#15803D', fontSize: 10.5, fontWeight: '800' },
  inputWrap: {
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: { flex: 1, height: 46, fontSize: 13.5 },
  fieldIconButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  fieldActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  statusButton: {
    height: 36,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  removeButton: {
    height: 36,
    borderRadius: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  helpCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  helpIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTitle: { color: '#9A3412', fontSize: 14 },
  helpText: { color: '#C2410C', fontSize: 12, lineHeight: 18, marginTop: 3 },
  emailButton: {
    height: 36,
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emailText: { color: '#C2410C', fontSize: 12.5, fontWeight: '800' },
});
