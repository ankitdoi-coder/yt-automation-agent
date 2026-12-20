import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/ui/AppScreen';
import { useTheme } from '@/hooks/useTheme';
import {
  AuthUser,
  PlanInfo,
  UserEntitlement,
  serverClient,
} from '@/services/api/serverClient';

const PLANS: PlanInfo[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    priceInr: 49,
    durationDays: 30,
    dailyVideoLimit: 0,
    creditsGrant: 10,
    canPublish: false,
    canAutopilot: false,
    badge: '10 Credits',
    features: ['10 video credits for 30 days', 'AI quiz and standard TTS', 'HD MP4 download'],
  },
  {
    id: 'bronze',
    name: 'Bronze',
    priceInr: 99,
    durationDays: 30,
    dailyVideoLimit: 1,
    creditsGrant: 0,
    canPublish: false,
    canAutopilot: false,
    badge: 'Basic',
    features: ['1 quiz video per day', 'Full AI and semi modes', 'All quiz themes'],
  },
  {
    id: 'silver',
    name: 'Silver',
    priceInr: 199,
    durationDays: 30,
    dailyVideoLimit: 3,
    creditsGrant: 0,
    canPublish: false,
    canAutopilot: false,
    badge: 'Value',
    features: ['3 quiz videos per day', '1080p export', 'All themes & voices'],
  },
  {
    id: 'gold',
    name: 'Gold',
    priceInr: 599,
    durationDays: 30,
    dailyVideoLimit: 10,
    creditsGrant: 0,
    canPublish: true,
    canAutopilot: false,
    badge: 'Most Popular',
    features: ['10 quiz videos per day', 'Direct YouTube, FB and Insta posting', 'All themes, voices & PDF export'],
  },
  {
    id: 'platinum',
    name: 'Platinum',
    priceInr: 999,
    durationDays: 30,
    dailyVideoLimit: 30,
    creditsGrant: 0,
    canPublish: true,
    canAutopilot: true,
    badge: 'Full Autopilot',
    features: ['Up to 30 videos per day', 'Direct posting and autopilot', 'Priority support'],
  },
];

export default function PlansScreen() {
  const router = useRouter();
  const { colors, tokens } = useTheme();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [purchasePlan, setPurchasePlan] = useState<PlanInfo | null>(null);
  const [targetEmail, setTargetEmail] = useState('');
  const [targetPlan, setTargetPlan] = useState<PlanInfo['id']>('bronze');
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    serverClient.getAuthSession().then((session) => {
      setUser(session?.user || null);
      setEntitlement(session?.user?.entitlement || null);
    }).catch(() => {});

    serverClient.getMe().then((me) => {
      setUser(me);
      setEntitlement(me.entitlement || null);
    }).catch(() => {});
  }, []);

  const openWhatsApp = (plan: PlanInfo) => {
    serverClient.createPaymentRequest(plan.id).catch(() => null);
    const message = `Hi Admin, I want to buy ${plan.name} (Rs.${plan.priceInr}) for GK Quiz Studio. My registered email is: ${user?.email || ''}`;
    Linking.openURL(`https://wa.me/918239512145?text=${encodeURIComponent(message)}`).catch(() => {
      Alert.alert('WhatsApp', 'Message +91 8239512145 or email ankitdoi82@gmail.com');
    });
  };

  const openUpi = (plan: PlanInfo) => {
    serverClient.createPaymentRequest(plan.id).catch(() => null);
    const note = `${plan.name} Plan - ${user?.email || ''}`;
    const url = `upi://pay?pa=ankitdoi82@oksbi&pn=GKQuizStudio&am=${plan.priceInr}&cu=INR&tn=${encodeURIComponent(note)}`;
    Linking.openURL(url).catch(() => openWhatsApp(plan));
  };

  const choosePlan = (plan: PlanInfo) => {
    if (user?.role === 'admin') {
      Alert.alert('Admin Account', 'Admin accounts already have unlimited access.');
      return;
    }
    setPurchasePlan(plan);
  };

  const activatePlan = async () => {
    if (!targetEmail.trim()) {
      Alert.alert('Email Required', 'Enter the registered user email.');
      return;
    }
    setActivating(true);
    try {
      await serverClient.adminActivatePlan(targetEmail.trim(), targetPlan, 30);
      Alert.alert('Plan Activated', `${targetPlan.toUpperCase()} activated for ${targetEmail.trim()} for 30 days.`);
      setTargetEmail('');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not activate plan.';
      Alert.alert('Activation Failed', message);
    } finally {
      setActivating(false);
    }
  };

  const isLocked = user?.role !== 'admin' && Boolean(entitlement?.locked);
  const currentPlan = entitlement?.planName || (isLocked ? 'Free Plan Locked' : 'Free Plan');

  return (
    <AppScreen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={[styles.title, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
            Subscription Plans
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: tokens.fonts.medium }}>
            GK Quiz Studio
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          style={styles.youtubeBanner}
          onPress={() => Linking.openURL('https://www.youtube.com/@examiqbharat')}
        >
          <Ionicons name="logo-youtube" size={22} color="#DC2626" />
          <View style={{ flex: 1 }}>
            <Text style={styles.youtubeTitle}>Demo Autopilot Channel — @examiqbharat</Text>
            <Text style={styles.youtubeText}>
              Completely run by GK Quiz Studio autopilot (demo channel only, not our main channel).
            </Text>
            <Text style={[styles.youtubeText, { color: '#DC2626', fontWeight: '800', marginTop: 4 }]}>
              Live autopilot demo dekhein →
            </Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.statusCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.statusLabel}>Current plan</Text>
          <Text style={[styles.statusPlan, { fontFamily: tokens.fonts.extraBold }]}>{currentPlan}</Text>
          <Text style={styles.statusDetail}>
            {isLocked
              ? 'Choose a plan or buy free ad credits.'
              : entitlement?.plan === 'free' || entitlement?.plan === 'starter'
              ? `${entitlement?.credits ?? 0} video credits remaining`
              : entitlement?.dailyVideoLimit
              ? `${entitlement.remainingToday}/${entitlement.dailyVideoLimit} videos remaining today`
              : 'Unlimited admin access'}
          </Text>
        </View>

        {PLANS.map((plan) => {
          const isCurrent = entitlement?.plan === plan.id;
          return (
            <View
              key={plan.id}
              style={[styles.planCard, { backgroundColor: colors.surface, borderColor: isCurrent ? colors.primary : colors.border }]}
            >
              <View style={styles.planHeader}>
                <View style={{ flex: 1 }}>
                  <View style={styles.planNameRow}>
                    <Text style={[styles.planName, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
                      {plan.name}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                      <Text style={{ color: colors.primary, fontSize: 10, fontFamily: tokens.fonts.bold }}>
                        {plan.badge}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>
                    {plan.creditsGrant ? `${plan.creditsGrant} video credits / 30 days` : `${plan.dailyVideoLimit} videos / day`}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: colors.primary, fontSize: 22, fontFamily: tokens.fonts.extraBold }}>
                    ₹{plan.priceInr}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                    {plan.creditsGrant ? '/ 30 days' : '/month'}
                  </Text>
                </View>
              </View>

              {plan.features.map((feature) => (
                <View key={feature} style={styles.featureRow}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={{ color: colors.text, fontSize: 13, flex: 1, fontFamily: tokens.fonts.medium }}>
                    {feature}
                  </Text>
                </View>
              ))}

              <TouchableOpacity
                style={[styles.buyButton, { backgroundColor: isCurrent ? colors.surfaceContainer : colors.primary }]}
                onPress={() => choosePlan(plan)}
                disabled={isCurrent}
              >
                <Text style={{ color: isCurrent ? colors.textSecondary : '#FFFFFF', fontFamily: tokens.fonts.bold }}>
                  {isCurrent ? 'Current Active Plan' : `Buy ${plan.name}`}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}

        {user?.role === 'admin' && (
          <View style={[styles.adminCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.adminTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
              Activate User Plan
            </Text>
            <TextInput
              value={targetEmail}
              onChangeText={setTargetEmail}
              placeholder="user@example.com"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.adminInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceContainer }]}
            />
            <View style={styles.planChips}>
              {(['starter', 'bronze', 'silver', 'gold', 'platinum'] as PlanInfo['id'][]).map((id) => (
                <TouchableOpacity
                  key={id}
                  onPress={() => setTargetPlan(id)}
                  style={[styles.planChip, { backgroundColor: targetPlan === id ? colors.primary : colors.surfaceContainer }]}
                >
                  <Text style={{ color: targetPlan === id ? '#FFF' : colors.text, fontSize: 11, fontFamily: tokens.fonts.bold }}>
                    {id.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={[styles.adminButton, { backgroundColor: colors.primary }]}
              onPress={activatePlan}
              disabled={activating}
            >
              <Text style={{ color: '#FFF', fontFamily: tokens.fonts.bold }}>
                {activating ? 'Activating...' : 'Activate 30 Days'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(purchasePlan)}
        transparent
        animationType="slide"
        onRequestClose={() => setPurchasePlan(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
                  {purchasePlan?.name}
                </Text>
                <Text style={{ color: colors.primary, fontSize: 18, fontFamily: tokens.fonts.extraBold }}>
                  ₹{purchasePlan?.priceInr} / month
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPurchasePlan(null)} style={[styles.closeButton, { backgroundColor: colors.surfaceContainer }]}>
                <Ionicons name="close" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={[styles.paymentInfo, { backgroundColor: colors.surfaceContainer }]}>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>UPI ID</Text>
              <Text style={{ color: colors.text, fontSize: 16, fontFamily: tokens.fonts.bold }}>
                ankitdoi82@oksbi
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 8 }}>
                Pay, then send the screenshot to admin on WhatsApp. The plan will be activated after payment confirmation.
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={() => purchasePlan && openUpi(purchasePlan)}
            >
              <Ionicons name="card-outline" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontFamily: tokens.fonts.bold }}>Pay via UPI</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: '#DCFCE7', borderColor: '#22C55E', borderWidth: 1 }]}
              onPress={() => purchasePlan && openWhatsApp(purchasePlan)}
            >
              <Ionicons name="logo-whatsapp" size={20} color="#16A34A" />
              <Text style={{ color: '#15803D', fontFamily: tokens.fonts.bold }}>Send Screenshot on WhatsApp</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 70,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17 },
  content: { padding: 16, gap: 14, paddingBottom: 100 },
  youtubeBanner: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  youtubeTitle: { color: '#DC2626', fontSize: 13, fontWeight: '800' },
  youtubeText: { color: '#991B1B', fontSize: 11.5, marginTop: 2 },
  statusCard: { borderRadius: 18, padding: 16 },
  statusLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 12 },
  statusPlan: { color: '#FFF', fontSize: 20, marginTop: 2 },
  statusDetail: { color: 'rgba(255,255,255,0.9)', fontSize: 12.5, marginTop: 5 },
  planCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  planHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  planNameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  planName: { fontSize: 17 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buyButton: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  adminTitle: { fontSize: 16 },
  adminInput: { height: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
  planChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  planChip: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  adminButton: { height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,31,58,0.48)' },
  modalCard: { borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 12, paddingBottom: 30 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 20 },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  paymentInfo: { borderRadius: 14, padding: 12, gap: 2 },
  modalButton: { height: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
