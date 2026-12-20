import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { serverClient } from '@/services/api/serverClient';

const PLANS = ['starter', 'bronze', 'silver', 'gold', 'platinum'] as const;

export default function AdminScreen() {
  const router = useRouter();
  const { colors, tokens } = useTheme();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<typeof PLANS[number]>('bronze');
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await serverClient.adminGetUsers();
      setUsers(data?.users || []);
    } catch {
      Alert.alert('Error', 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleActivatePlan = async () => {
    if (!selectedUser) return;
    setActivating(true);
    try {
      await serverClient.adminActivatePlan(selectedUser.email, selectedPlan, 30);
      Alert.alert('Success', `${selectedPlan.toUpperCase()} activated for ${selectedUser.email} (30 days).`);
      setSelectedUser(null);
      loadUsers();
    } catch (err: any) {
      Alert.alert('Failed', err?.message || 'Could not activate plan.');
    } finally {
      setActivating(false);
    }
  };

  const handleBlockUser = async (user: any) => {
    Alert.alert(
      user.blocked ? 'Unblock User' : 'Block User',
      `${user.blocked ? 'Unblock' : 'Block'} ${user.email}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: 'destructive',
          onPress: async () => {
            try {
              await serverClient.adminSetUserBlocked(user.id, !user.blocked);
              loadUsers();
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed');
            }
          },
        },
      ]
    );
  };

  const getPlanColor = (plan: string) => {
    switch (plan) {
      case 'platinum': return '#7C3AED';
      case 'gold': return '#D97706';
      case 'silver': return '#6B7280';
      case 'bronze': return '#92400E';
      case 'starter': return '#059669';
      default: return '#9CA3AF';
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
          Admin Panel
        </Text>
        <TouchableOpacity onPress={loadUsers} style={styles.backBtn}>
          <Ionicons name="refresh" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={[styles.sectionLabel, { color: colors.textSecondary, fontFamily: tokens.fonts.bold }]}>
              {users.length} Registered Users
            </Text>
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="people-outline" size={48} color={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, marginTop: 8 }}>No users found</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.userRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => { setSelectedUser(item); setSelectedPlan(item.plan || 'bronze'); }}
            >
              <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
                <Text style={[styles.avatarText, { color: colors.primary, fontFamily: tokens.fonts.bold }]}>
                  {(item.name || item.email || 'U').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.userInfo}>
                <Text style={[styles.userName, { color: colors.text, fontFamily: tokens.fonts.semiBold }]} numberOfLines={1}>
                  {item.name || 'Unknown'}
                </Text>
                <Text style={[styles.userEmail, { color: colors.textSecondary }]} numberOfLines={1}>
                  {item.email}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                  {item.videosToday ?? 0} videos today • {item.credits ?? 0} credits
                </Text>
              </View>
              <View style={styles.userRight}>
                <View style={[styles.planBadge, { backgroundColor: getPlanColor(item.plan) }]}>
                  <Text style={styles.planBadgeText}>{(item.plan || 'free').toUpperCase()}</Text>
                </View>
                {item.blocked && (
                  <View style={[styles.planBadge, { backgroundColor: colors.error }]}>
                    <Text style={styles.planBadgeText}>BLOCKED</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <Modal visible={Boolean(selectedUser)} transparent animationType="slide" onRequestClose={() => setSelectedUser(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSelectedUser(null)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
              {selectedUser?.name || selectedUser?.email}
            </Text>
            <Text style={[styles.modalSub, { color: colors.textSecondary }]}>
              {selectedUser?.email} • Current: {(selectedUser?.plan || 'free').toUpperCase()}
            </Text>

            <Text style={[styles.sectionLabel, { color: colors.textSecondary, fontFamily: tokens.fonts.bold, marginTop: 12 }]}>
              Activate Plan (30 days)
            </Text>
            <View style={styles.planChips}>
              {PLANS.map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setSelectedPlan(p)}
                  style={[styles.chip, {
                    backgroundColor: selectedPlan === p ? colors.primary : colors.surfaceContainer,
                    borderColor: selectedPlan === p ? colors.primary : colors.border,
                  }]}
                >
                  <Text style={{ color: selectedPlan === p ? '#FFF' : colors.text, fontSize: 12, fontFamily: tokens.fonts.bold }}>
                    {p.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.primary }]}
              onPress={handleActivatePlan}
              disabled={activating}
            >
              {activating ? <ActivityIndicator size="small" color="#FFF" /> : (
                <Text style={{ color: '#FFF', fontFamily: tokens.fonts.bold }}>Activate Plan</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: selectedUser?.blocked ? '#DCFCE7' : '#FEE2E2', marginTop: 6 }]}
              onPress={() => { setSelectedUser(null); if (selectedUser) handleBlockUser(selectedUser); }}
            >
              <Text style={{ color: selectedUser?.blocked ? '#15803D' : colors.error, fontFamily: tokens.fonts.bold }}>
                {selectedUser?.blocked ? 'Unblock User' : 'Block User'}
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  headerTitle: { fontSize: 18 },
  backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  list: { padding: 16, gap: 10, paddingBottom: 100 },
  sectionLabel: { fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16 },
  userInfo: { flex: 1, gap: 2 },
  userName: { fontSize: 14 },
  userEmail: { fontSize: 12 },
  userRight: { gap: 4, alignItems: 'flex-end' },
  planBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  planBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,12,41,0.45)', justifyContent: 'flex-end', padding: 16 },
  modalSheet: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 6 },
  modalTitle: { fontSize: 17 },
  modalSub: { fontSize: 12 },
  planChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  actionBtn: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
});
