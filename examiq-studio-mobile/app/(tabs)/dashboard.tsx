import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useProjects } from '@/hooks/useProjects';
import { useTheme } from '@/hooks/useTheme';
import { serverClient, UserEntitlement } from '@/services/api/serverClient';
import { VideoProject } from '@/types';
import {
  AppScreen,
  GradientHero,
  PrimaryGradientButton,
  ProjectCard,
  SectionHeader,
  StatCard,
} from '@/components/ui';

type TimeRange = 'all' | '7d' | '30d';

const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  all: 'All Time',
  '7d': 'Last 7 Days',
  '30d': 'Last 30 Days',
};

export default function DashboardScreen() {
  const router = useRouter();
  const { projects, loading, error, deleteProject, refresh } = useProjects();
  const { colors, tokens } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [userInitial, setUserInitial] = useState('A');
  const [isAccountLocked, setIsAccountLocked] = useState(false);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [userRole, setUserRole] = useState<'admin' | 'user'>('admin');
  const [menuProject, setMenuProject] = useState<VideoProject | null>(null);

  const fetchEntitlement = async () => {
    try {
      const me = await serverClient.getMe();
      const name = me.name || me.email || 'A';
      setUserInitial(name.trim().charAt(0).toUpperCase() || 'A');
      setUserRole(me.role);
      setEntitlement(me.entitlement ?? null);
      setIsAccountLocked(me.role !== 'admin' && Boolean(me.entitlement?.locked));
    } catch {
      // fallback to cached session if server unreachable
      const session = await serverClient.getAuthSession();
      if (session?.user) {
        const name = session.user.name || session.user.email || 'A';
        setUserInitial(name.trim().charAt(0).toUpperCase() || 'A');
        setUserRole(session.user.role);
        if (session.user.entitlement) {
          setEntitlement(session.user.entitlement);
          setIsAccountLocked(session.user.role !== 'admin' && Boolean(session.user.entitlement.locked));
        }
      }
    }
  };

  useEffect(() => {
    refresh();
    fetchEntitlement();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refresh(), fetchEntitlement()]);
    setRefreshing(false);
  };

  const cycleTimeRange = () => {
    setTimeRange((prev) => (prev === 'all' ? '7d' : prev === '7d' ? '30d' : 'all'));
  };

  const scopedProjects = useMemo(() => {
    if (timeRange === 'all') return projects;
    const days = timeRange === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return projects.filter((p) => p.createdAtEpochMs >= cutoff);
  }, [projects, timeRange]);

  const totalCount = scopedProjects.length;
  const publishedCount = scopedProjects.filter((p) => p.status === 'published').length;
  const draftCount = scopedProjects.filter((p) => p.status === 'draft').length;
  const reviewCount = scopedProjects.filter((p) => p.status === 'needs_review').length;
  const alertCount = projects.filter(
    (p) => p.status === 'failed' || p.status === 'needs_review'
  ).length;

  const recentProjects = useMemo(() => projects.slice(0, 5), [projects]);

  const handleCreateNew = () => {
    if (isAccountLocked) { router.push('/buy-plans'); return; }
    router.push('/create-mode');
  };

  const handleOpenProject = (project: VideoProject) => {
    if (project.outputMp4Path) {
      router.push({ pathname: '/semi/preview/[projectId]', params: { projectId: project.id } });
      return;
    }
    if (project.workflow === 'semi') {
      router.push({ pathname: '/semi/[projectId]', params: { projectId: project.id } });
      return;
    }
    router.push({ pathname: '/builder/topic', params: { projectId: project.id } });
  };

  const handleContinueProject = (project: VideoProject) => {
    if (project.workflow === 'semi') {
      router.push({ pathname: '/semi/[projectId]', params: { projectId: project.id } });
      return;
    }
    const route =
      project.status === 'published' ? '/builder/publish' :
      project.status === 'approved' ? '/builder/render' :
      project.status === 'needs_review' ? '/builder/review' : '/builder/mode';
    router.push({ pathname: route as any, params: { projectId: project.id } });
  };

  const handleDelete = (project: VideoProject) => {
    Alert.alert('Delete Project', `Delete "${project.title || 'Untitled Quiz'}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteProject(project.id) },
    ]);
  };

  const handleDownloadFromMenu = async (project: VideoProject) => {
    if (!project.outputMp4Path) {
      Alert.alert('No Video Yet', 'Please render or generate the video first before downloading.');
      return;
    }
    try {
      const rawPath = project.outputMp4Path.trim();
      let localUri = rawPath;
      if (/^https?:\/\//i.test(rawPath) || rawPath.startsWith('/api/')) {
        const cfg = await serverClient.getConfig();
        const url = /^https?:\/\//i.test(rawPath) ? rawPath : `${cfg.url}${rawPath}`;
        const headers: Record<string, string> = cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {};
        const target = `${FileSystemLegacy.cacheDirectory}dl_${project.id}.mp4`;
        const dl = await FileSystemLegacy.downloadAsync(url, target, { headers });
        if (dl.status !== 200) throw new Error(`Download failed (HTTP ${dl.status})`);
        localUri = dl.uri;
      }
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (perm.granted) {
        await MediaLibrary.saveToLibraryAsync(localUri);
        Alert.alert('Downloaded!', 'Video saved to your phone Gallery / Movies.');
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(localUri);
      } else {
        Alert.alert('Saved', `Video ready at ${localUri}`);
      }
    } catch (err: any) {
      Alert.alert('Download Failed', err?.message || 'Could not download video.');
    }
  };

  const handlePostToPlatform = async (project: VideoProject, platform: 'youtube' | 'facebook' | 'instagram') => {
    try {
      const status = await serverClient.getPublishStatus();
      if (!Boolean(status?.[platform])) {
        Alert.alert('API Key Not Connected', 'Your API key is not connected. Contact admin: ankitdoi82@gmail.com');
        return;
      }
    } catch {
      Alert.alert('API Key Not Connected', 'Your API key is not connected. Contact admin: ankitdoi82@gmail.com');
      return;
    }
    if (!project.outputMp4Path) {
      Alert.alert('No Video Yet', 'Please generate/render the video first before posting.');
      return;
    }
    router.push({ pathname: '/builder/publish', params: { projectId: project.id, platform } });
  };

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      {/* Top Header Row */}
      <View style={styles.topRow}>
        <View style={styles.brandLeft}>
          <Image source={require('../../assets/logo.jpg')} style={styles.logoSquare} resizeMode="contain" />
          <View>
            <Text style={[styles.brandTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
              GK Quiz Studio
            </Text>
            <Text style={[styles.brandSub, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
              Quiz Video Studio
            </Text>
          </View>
        </View>

        <View style={styles.topRight}>
          <TouchableOpacity
            style={[styles.bellBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push('/(tabs)/history')}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
            {alertCount > 0 && (
              <View style={[styles.bellBadge, { backgroundColor: colors.error }]}>
                <Text style={styles.bellBadgeText}>{alertCount > 9 ? '9+' : alertCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push('/(tabs)/settings')}>
            <LinearGradient colors={tokens.gradients.avatar} style={styles.avatarCircle}>
              <Text style={[styles.avatarText, { fontFamily: tokens.fonts.bold }]}>{userInitial}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      {/* Plan Strip */}
      <View style={[styles.planStrip, {
        backgroundColor: isAccountLocked ? '#FEE2E2' : colors.surface,
        borderColor: isAccountLocked ? '#FCA5A5' : colors.border,
      }]}>
        <TouchableOpacity activeOpacity={0.85} onPress={() => router.push('/buy-plans')} style={styles.planStripLeft}>
          <View style={[styles.planStripDot, { backgroundColor: isAccountLocked ? colors.error : '#10B981' }]} />
          <Text style={[styles.planStripText, {
            color: isAccountLocked ? colors.error : colors.text,
            fontFamily: tokens.fonts.bold,
          }]} numberOfLines={1}>
            {userRole === 'admin'
              ? 'Admin Unlimited • All Active'
              : entitlement === null
              ? 'Loading plan...'
              : entitlement.plan === 'free' || entitlement.plan === 'starter'
              ? `${entitlement.planName} • ${entitlement.credits ?? 0} Credits Left`
              : entitlement.dailyVideoLimit > 0
              ? `${entitlement.planName} • ${entitlement.remainingToday}/${entitlement.dailyVideoLimit} left today`
              : `${entitlement.planName} • Unlimited`}
          </Text>
        </TouchableOpacity>

        <View style={styles.planStripActions}>
          <TouchableOpacity
            onPress={() => router.push('/buy-plans')}
            style={[styles.buyPlanChip, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.buyPlanChipText, { fontFamily: tokens.fonts.bold }]}>
              {userRole === 'admin' ? 'Plans' : 'Buy Plan'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <GradientHero onCreatePress={handleCreateNew} />

      {/* Overview */}
      <View style={styles.overviewSection}>
        <SectionHeader
          title="Overview"
          rightSlot={
            <TouchableOpacity
              onPress={cycleTimeRange}
              style={[styles.rangePill, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={[styles.rangeText, { color: colors.text, fontFamily: tokens.fonts.semiBold }]}>
                {TIME_RANGE_LABELS[timeRange]}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          }
        />
        <View style={styles.statsGrid}>
          <StatCard title="Total Projects" value={totalCount} backgroundColor={colors.statLavender} iconBg="#6B34EC" icon="folder-open" />
          <StatCard title="Published" value={publishedCount} backgroundColor={colors.statMint} iconBg="#10B981" icon="checkmark-circle" />
          <StatCard title="Drafts" value={draftCount} backgroundColor={colors.statPeach} iconBg="#F59E0B" icon="document-text" />
          <StatCard title="Needs Review" value={reviewCount} backgroundColor={colors.statPink} iconBg="#EF4444" icon="time" />
        </View>
      </View>

      {error ? (
        <View style={[styles.errorBanner, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}>
          <Ionicons name="alert-circle" size={18} color={colors.error} />
          <Text style={{ color: colors.error, fontSize: 13, flex: 1 }}>{error}</Text>
        </View>
      ) : null}

      <SectionHeader title="Recent Projects" actionLabel="View All →" onActionPress={() => router.push('/(tabs)/history')} />
    </View>
  );

  return (
    <AppScreen edges={['top']}>
      <FlatList
        data={recentProjects}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        renderItem={({ item }) => (
          <ProjectCard
            project={item}
            variant="compact"
            onOpen={() => handleOpenProject(item)}
            onMenuPress={() => setMenuProject(item)}
          />
        )}
        refreshControl={<RefreshControl refreshing={refreshing || loading} onRefresh={onRefresh} colors={[colors.primary]} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }, tokens.shadows.card]}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="film-outline" size={32} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text, fontFamily: tokens.fonts.bold }]}>No projects yet</Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
              Tap "Create Project" to generate your first AI or Semi Automation quiz video.
            </Text>
            <PrimaryGradientButton title="Create Project" icon="add" onPress={handleCreateNew} style={{ marginTop: 6, width: '100%' }} />
          </View>
        }
      />

      {/* Project Actions Modal */}
      <Modal visible={Boolean(menuProject)} transparent animationType="fade" onRequestClose={() => setMenuProject(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuProject(null)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => {}}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: tokens.fonts.bold }]} numberOfLines={1}>
                {menuProject?.title || menuProject?.topic || 'Project Actions'}
              </Text>
              <TouchableOpacity onPress={() => setMenuProject(null)} style={[styles.modalCloseBtn, { backgroundColor: colors.surfaceContainer }]}>
                <Ionicons name="close" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>

            {[
              { label: 'Open / Preview', icon: 'play', bg: colors.primarySoft, color: colors.primary, onPress: () => { const p = menuProject; setMenuProject(null); if (p) handleOpenProject(p); } },
              { label: 'Continue Editing', icon: 'create-outline', bg: colors.primarySoft, color: colors.primary, onPress: () => { const p = menuProject; setMenuProject(null); if (p) handleContinueProject(p); } },
              { label: 'Download Video', icon: 'download-outline', bg: '#DCFCE7', color: '#15803D', onPress: () => { const p = menuProject; setMenuProject(null); if (p) handleDownloadFromMenu(p); } },
            ].map((item) => (
              <TouchableOpacity key={item.label} style={styles.modalRow} onPress={item.onPress}>
                <View style={[styles.modalIcon, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon as any} size={18} color={item.color} />
                </View>
                <Text style={[styles.modalRowText, { color: colors.text, fontFamily: tokens.fonts.semiBold }]}>{item.label}</Text>
              </TouchableOpacity>
            ))}

            <View style={[styles.postToBox, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
              <Text style={[styles.postToLabel, { color: colors.textSecondary, fontFamily: tokens.fonts.bold }]}>Post to</Text>
              <View style={styles.postToRow}>
                {([
                  { platform: 'youtube', bg: '#FEE2E2', color: '#DC2626', icon: 'logo-youtube', label: 'YT' },
                  { platform: 'facebook', bg: '#DBEAFE', color: '#1877F2', icon: 'logo-facebook', label: 'FB' },
                  { platform: 'instagram', bg: '#FCE7F3', color: '#E1306C', icon: 'logo-instagram', label: 'Insta' },
                ] as const).map((s) => (
                  <TouchableOpacity key={s.platform} style={[styles.socialBtn, { backgroundColor: s.bg }]}
                    onPress={() => { const p = menuProject; setMenuProject(null); if (p) handlePostToPlatform(p, s.platform); }}>
                    <Ionicons name={s.icon} size={16} color={s.color} />
                    <Text style={[styles.socialBtnText, { color: s.color, fontFamily: tokens.fonts.bold }]}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <TouchableOpacity style={styles.modalRow} onPress={() => { const p = menuProject; setMenuProject(null); if (p) handleDelete(p); }}>
              <View style={[styles.modalIcon, { backgroundColor: '#FEE2E2' }]}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </View>
              <Text style={[styles.modalRowText, { color: colors.error, fontFamily: tokens.fonts.semiBold }]}>Delete Project</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 110 },
  headerBlock: { gap: 18 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoSquare: { width: 58, height: 58, borderRadius: 20 },
  brandTitle: { fontSize: 18, lineHeight: 22 },
  brandSub: { fontSize: 12 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  planStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1 },
  planStripLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  planStripDot: { width: 8, height: 8, borderRadius: 4 },
  planStripText: { fontSize: 12.5 },
  planStripActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  buyPlanChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  buyPlanChipText: { color: '#FFFFFF', fontSize: 11 },
  bellBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bellBadge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  avatarCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 16 },
  overviewSection: { gap: 2 },
  rangePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  rangeText: { fontSize: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
  emptyCard: { padding: 24, borderRadius: 22, borderWidth: 1, alignItems: 'center', gap: 10, marginTop: 4 },
  emptyIconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 17 },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 12, 41, 0.45)', justifyContent: 'flex-end', padding: 16 },
  modalSheet: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 6 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, marginBottom: 4, borderBottomWidth: 1, gap: 10 },
  modalTitle: { flex: 1, fontSize: 16 },
  modalCloseBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  modalRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  modalIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalRowText: { fontSize: 15 },
  postToBox: { paddingVertical: 10, marginVertical: 4, borderTopWidth: 1, borderBottomWidth: 1, gap: 8 },
  postToLabel: { fontSize: 12 },
  postToRow: { flexDirection: 'row', gap: 8 },
  socialBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 12 },
  socialBtnText: { fontSize: 12.5 },
});
