import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Switch, TextInput, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/ui/AppScreen';
import { useTheme } from '@/hooks/useTheme';
import { resolveIconName } from '@/utils/iconUtils';
import { AuthUser, PlanInfo, serverClient } from '@/services/api/serverClient';

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, colorScheme, toggleColorScheme } = useTheme();
  const [biometricLock, setBiometricLock] = useState(false);
  const [autoSave, setAutoSave] = useState(true);
  const [highQualityRender, setHighQualityRender] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [serverToken, setServerToken] = useState('');
  const [serverStatus, setServerStatus] = useState<string | null>(null);
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [testingServer, setTestingServer] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [activateEmail, setActivateEmail] = useState('');
  const [activatePlanId, setActivatePlanId] = useState<PlanInfo['id']>('bronze');
  const [activatingPlan, setActivatingPlan] = useState(false);

  const handleAdminActivatePlan = async () => {
    if (!activateEmail.trim()) {
      Alert.alert('Email Required', 'Enter the registered user email to activate.');
      return;
    }
    setActivatingPlan(true);
    try {
      await serverClient.adminActivatePlan(activateEmail, activatePlanId, 30);
      Alert.alert('Plan Activated', `${activatePlanId.toUpperCase()} activated for ${activateEmail.trim()} (30 days).`);
      setActivateEmail('');
    } catch (err: any) {
      Alert.alert('Activation Failed', err?.message || 'Could not activate plan.');
    } finally {
      setActivatingPlan(false);
    }
  };

  useEffect(() => {
    serverClient.getAuthSession().then((s) => {
      setAuthUser(s?.user || null);
      if (s?.user?.role === 'admin') {
        serverClient.getConfig().then((cfg) => {
          setServerUrl(cfg.url);
          setServerToken(cfg.token);
        });
      }
    });
    serverClient.getMe().then((me) => {
      setAuthUser(me);
      if (me.role === 'admin') {
        serverClient.getConfig().then((cfg) => {
          setServerUrl(cfg.url);
          setServerToken(cfg.token);
        });
      }
    }).catch(() => {});
  }, []);

  const handleLogout = async () => {
    await serverClient.logout();
    router.replace('/login');
  };

  const handleSaveAndTestServer = async () => {
    setTestingServer(true);
    setServerStatus(null);
    await serverClient.saveConfig(serverUrl, serverToken);
    const res = await serverClient.testConnection(serverUrl, serverToken);
    setTestingServer(false);
    if (res.ok) {
      setServerOk(true);
      const freeMb = res.memoryMb?.systemFree ?? '?';
      setServerStatus(`Connected! Free RAM: ${freeMb} MB • Queue: ${res.queue?.running ?? 0} running`);
    } else {
      setServerOk(false);
      setServerStatus(res.error || 'Connection failed');
    }
  };

  return (
    <AppScreen edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: 'transparent', borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        </View>

        {/* Account & Logout */}
        <View style={[styles.card, { backgroundColor: colors.surface, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }]}>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>
                {authUser?.name || 'Admin'}
              </Text>
              <View style={{ backgroundColor: colors.primary + '18', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 }}>
                <Text style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>
                  {(authUser?.role || 'admin').toUpperCase()}
                </Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, color: colors.textSecondary }} numberOfLines={1}>
              {authUser?.email || 'Authenticated Session'}
            </Text>
          </View>
          <TouchableOpacity
            style={{ backgroundColor: colors.error + '18', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={16} color={colors.error} />
            <Text style={{ color: colors.error, fontWeight: '700', fontSize: 13 }}>Logout</Text>
          </TouchableOpacity>
        </View>

        {/* Subscription & Plans shortcut */}
        <TouchableOpacity
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18 }]}
          onPress={() => router.push('/buy-plans')}
        >
          <View style={styles.settingsRow}>
            <View style={styles.settingsLeft}>
              <View style={[styles.settingsIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="diamond-outline" size={22} color={colors.primary} />
              </View>
              <View style={styles.settingsInfo}>
                <Text style={[styles.settingsLabel, { color: colors.text }]}>Subscription &amp; Plans</Text>
                <Text style={[styles.settingsSubtitle, { color: colors.textSecondary }]}>
                  {authUser?.role === 'admin'
                    ? 'Manage SaaS plans & activate user accounts'
                    : 'View your active plan & daily video limits'}
                </Text>
              </View>
            </View>
            <Ionicons name={resolveIconName('chevron-forward')} size={22} color={colors.textSecondary} />
          </View>
        </TouchableOpacity>

        {/* Admin Only: Activate User Plan directly in Settings */}
        {authUser?.role === 'admin' && (
          <View style={[styles.card, { backgroundColor: colors.surface, padding: 16, gap: 10, borderColor: colors.primary, borderWidth: 1, borderRadius: 18 }]}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>
              Admin: Activate User Plan
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Enter user email after UPI payment to unlock their plan for 30 days.
            </Text>
            <TextInput
              style={{
                backgroundColor: colors.surfaceContainer,
                color: colors.text,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 14,
              }}
              placeholder="user@example.com"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              keyboardType="email-address"
              value={activateEmail}
              onChangeText={setActivateEmail}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(['starter', 'bronze', 'silver', 'gold', 'platinum'] as PlanInfo['id'][]).map((p) => {
                const sel = activatePlanId === p;
                return (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setActivatePlanId(p)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 99,
                      borderWidth: 1,
                      backgroundColor: sel ? colors.primary : colors.surfaceContainer,
                      borderColor: sel ? colors.primary : colors.border,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: sel ? '#FFF' : colors.text }}>
                      {p.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity
              onPress={handleAdminActivatePlan}
              disabled={activatingPlan}
              style={{
                backgroundColor: colors.primary,
                borderRadius: 10,
                paddingVertical: 11,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13.5 }}>
                {activatingPlan ? 'Activating...' : 'Activate Plan (30 Days)'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Admin Only: Backend Server (Oracle VM) */}
        {authUser?.role === 'admin' && (
          <>
            <View style={[styles.sectionHeader, { backgroundColor: colors.surface }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Backend Server (Oracle VM)</Text>
            </View>

            <View style={[styles.card, { backgroundColor: colors.surface, padding: 16, gap: 10 }]}>
              <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                Connect to your Node.js server (holds API keys, renders MP4s, publishes to YT/FB/IG).
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.surfaceContainer,
                  color: colors.text,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                }}
                placeholder="http://<ORACLE_VM_IP>:3001"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                value={serverUrl}
                onChangeText={setServerUrl}
              />
              <TextInput
                style={{
                  backgroundColor: colors.surfaceContainer,
                  color: colors.text,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                }}
                placeholder="APP_API_TOKEN (optional)"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                value={serverToken}
                onChangeText={setServerToken}
              />
              <TouchableOpacity
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: 10,
                  paddingVertical: 12,
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'center',
                  gap: 8,
                }}
                onPress={handleSaveAndTestServer}
                disabled={testingServer}
              >
                {testingServer ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Ionicons name="cloud-done" size={18} color="#FFF" />
                )}
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>
                  {testingServer ? 'Connecting...' : 'Save & Test Connection'}
                </Text>
              </TouchableOpacity>
              {serverStatus && (
                <Text style={{ fontSize: 12, fontWeight: '600', color: serverOk ? colors.success : colors.error }}>
                  {serverStatus}
                </Text>
              )}
            </View>
          </>
        )}

        {/* Credentials shortcut */}
          <TouchableOpacity style={[styles.card, { backgroundColor: colors.surface }]} onPress={() => router.push('/settings/credentials')}>
            <View style={styles.settingsRow}>
              <View style={styles.settingsLeft}>
                <View style={[styles.settingsIcon, { backgroundColor: '#FF5BDB20' }]}>
                  <Ionicons name={resolveIconName('key')} size={24} color={colors.primary} />
                </View>
                <View style={styles.settingsInfo}>
                  <Text style={[styles.settingsLabel, { color: colors.text }]}>API Credentials</Text>
                  <Text style={[styles.settingsSubtitle, { color: colors.textSecondary }]}>
                    Manage API keys and OAuth tokens
                  </Text>
                </View>
              </View>
              <Ionicons name={resolveIconName('chevron-forward')} size={24} color={colors.textSecondary} />
            </View>
          </TouchableOpacity>

        {/* General Settings */}
        <View style={[styles.sectionHeader, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>General</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <SettingRow
            label="Biometric Lock"
            subtitle="Require fingerprint/face to access credentials"
            icon="finger-print"
            value={biometricLock}
            onValueChange={setBiometricLock}
          />

          <SettingRow
            label="Auto-save Projects"
            subtitle="Automatically save project progress"
            icon={resolveIconName('save')}
            value={autoSave}
            onValueChange={setAutoSave}
          />

          <SettingRow
            label="High Quality Render"
            subtitle="Use higher bitrate for video output (larger files)"
            icon="videocam"
            value={highQualityRender}
            onValueChange={setHighQualityRender}
          />

          <SettingRow
            label="Dark Mode"
            subtitle="Switch between Light Lavender and Dark Navy theme"
            icon={resolveIconName('moon')}
            value={colorScheme === 'dark'}
            onValueChange={toggleColorScheme}
          />
        </View>

        {/* Storage */}
        <View style={[styles.sectionHeader, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Storage</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <SettingRow
            label="Clear Cache"
            subtitle="Remove temporary files and cached data"
            icon="trash"
            isButton
            onPress={() => {}}
          />

          <SettingRow
            label="Export All Data"
            subtitle="Backup projects, credentials, and settings"
            icon="download"
            isButton
            onPress={() => {}}
          />

          <SettingRow
            label="Import Data"
            subtitle="Restore from backup file"
            icon="cloud-upload-outline"
            isButton
            onPress={() => setShowImportDialog(true)}
          />
        </View>

        {/* About */}
        <View style={[styles.sectionHeader, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>About</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <SettingRow
            label="Version"
            subtitle="1.0.0"
            icon="information-circle"
            showChevron={false}
          />

          <SettingRow
            label="Open Source Licenses"
            subtitle="View third-party library licenses"
            icon="document-text"
            isButton
            onPress={() => {}}
          />

          <SettingRow
            label="Privacy Policy"
            subtitle="Read our privacy policy"
            icon="shield-checkmark"
            isButton
            onPress={() => {}}
          />

          <SettingRow
            label="Terms of Service"
            subtitle="Read our terms of service"
            icon="document"
            isButton
            onPress={() => {}}
          />
        </View>

        {/* Danger Zone */}
        <View style={[styles.sectionHeader, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: colors.error }]}>Danger Zone</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <SettingRow
            label="Reset All Data"
            subtitle="Delete all projects, credentials, and settings (cannot be undone)"
            icon="warning"
            isButton
            onPress={() => {}}
            destructive
          />
        </View>
      </ScrollView>
    </AppScreen>
  );
}

function SettingRow({ 
  label, 
  subtitle, 
  icon, 
  value, 
  onValueChange, 
  isButton = false, 
  onPress, 
  disabled = false,
  showChevron = true,
  destructive = false
}: { 
  label: string; 
  subtitle: string; 
  icon: string; 
  value?: boolean; 
  onValueChange?: (value: boolean) => void; 
  isButton?: boolean; 
  onPress?: () => void; 
  disabled?: boolean; 
  showChevron?: boolean; 
  destructive?: boolean;
}) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      style={[styles.settingsRow, disabled && styles.settingsRowDisabled]}
      onPress={disabled ? undefined : (isButton ? onPress : () => onValueChange?.(!value))}
      activeOpacity={0.8}
      disabled={disabled}
    >
      <View style={styles.settingsLeft}>
        <View style={[styles.settingsIcon, { backgroundColor: `${destructive ? '#EA4335' : colors.primary}20` }]}>
          <Ionicons name={icon as any} size={22} color={destructive ? colors.error : colors.primary} />
        </View>
        <View style={styles.settingsInfo}>
          <Text style={[styles.settingsLabel, destructive ? { color: colors.error } : { color: colors.text }]}>
            {label}
          </Text>
          <Text style={[styles.settingsSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
      </View>
      
      {isButton ? (
        <View style={styles.actionBox}>
          <Text style={[styles.buttonText, { color: destructive ? colors.error : colors.primary }]}>Action</Text>
        </View>
      ) : (
        <>
          {showChevron && !disabled && (
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          )}
          {!isButton && value !== undefined && (
            <Switch
              value={value}
              onValueChange={disabled ? undefined : onValueChange}
              disabled={disabled}
              trackColor={{ false: '#333', true: colors.primary }}
              thumbColor={destructive ? colors.error : colors.primary}
            />
          )}
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: 16, borderBottomWidth: 1, borderTopWidth: 0 },
  headerTitle: { fontSize: 24, fontWeight: '800' },
  scrollContent: { padding: 16, paddingBottom: 100 },
  sectionHeader: { padding: 16, paddingTop: 24, paddingBottom: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 16 },
  settingsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 16 },
  settingsRowDisabled: { opacity: 0.5 },
  settingsLeft: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 },
  settingsIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  settingsInfo: { gap: 3, flex: 1, minWidth: 0, paddingRight: 8 },
  settingsLabel: { fontSize: 15, fontWeight: '600' },
  settingsSubtitle: { fontSize: 12, lineHeight: 17, flexWrap: 'wrap' },
  actionBox: { minWidth: 48, paddingTop: 4, alignItems: 'flex-end', justifyContent: 'flex-start' },
  buttonText: { fontSize: 14, fontWeight: '600' },
  destructive: { color: '#EA4335' },
});