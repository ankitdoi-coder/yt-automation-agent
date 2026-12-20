import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { useProjects } from '@/hooks/useProjects';
import { VideoProject } from '@/types';
import { AppScreen, FilterChip, ProjectCard } from '@/components/ui';

type HistoryFilter = 'all' | 'ai' | 'semi' | 'published' | 'draft' | 'failed';

const FILTER_ITEMS: { key: HistoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'ai', label: 'AI' },
  { key: 'semi', label: 'Semi' },
  { key: 'published', label: 'Published' },
  { key: 'draft', label: 'Drafts' },
  { key: 'failed', label: 'Failed' },
];

export default function HistoryScreen() {
  const router = useRouter();
  const { projects, loading, refresh, deleteProject } = useProjects();
  const { colors, tokens } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<HistoryFilter>('all');

  const totalCount = projects.length;
  const publishedCount = projects.filter((p) => p.status === 'published').length;
  const draftCount = projects.filter((p) => p.status === 'draft').length;
  const failedCount = projects.filter((p) => p.status === 'failed').length;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (activeFilter === 'ai' && p.workflow === 'semi') return false;
      if (activeFilter === 'semi' && p.workflow !== 'semi') return false;
      if (activeFilter === 'published' && p.status !== 'published') return false;
      if (activeFilter === 'draft' && p.status !== 'draft') return false;
      if (activeFilter === 'failed' && p.status !== 'failed') return false;
      if (!q) return true;
      return (
        (p.title || '').toLowerCase().includes(q) ||
        (p.topic || '').toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery, activeFilter]);

  const handleOpen = (project: VideoProject) => {
    if (project.outputMp4Path) {
      router.push({ pathname: '/semi/preview/[projectId]', params: { projectId: project.id } });
    } else if (project.workflow === 'semi') {
      router.push({ pathname: '/semi/[projectId]', params: { projectId: project.id } });
    } else {
      router.push({ pathname: '/builder/topic', params: { projectId: project.id } });
    }
  };

  const handleEdit = (project: VideoProject) => {
    if (project.workflow === 'semi') {
      router.push({ pathname: '/semi/[projectId]', params: { projectId: project.id } });
    } else {
      router.push({ pathname: '/builder/topic', params: { projectId: project.id } });
    }
  };

  const handleDelete = (project: VideoProject) => {
    Alert.alert('Delete Project', `Delete "${project.title || 'Untitled Quiz'}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteProject(project.id) },
    ]);
  };

  const renderListHeader = () => (
    <View style={styles.listHeader}>
      {/* Compact 1-Row Stats Strip */}
      <View
        style={[
          styles.compactStatsBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
          tokens.shadows.card,
        ]}
      >
        <CompactStat label="Total" value={totalCount} color={colors.primary} />
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <CompactStat label="Published" value={publishedCount} color={colors.success} />
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <CompactStat label="Drafts" value={draftCount} color={colors.warning} />
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <CompactStat label="Failed" value={failedCount} color={colors.error} />
      </View>

      {/* Search Bar */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search projects by title or topic..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.searchInput, { color: colors.text, fontFamily: tokens.fonts.medium }]}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {FILTER_ITEMS.map((item) => (
          <FilterChip
            key={item.key}
            label={item.label}
            active={activeFilter === item.key}
            onPress={() => setActiveFilter(item.key)}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <AppScreen edges={['top']}>
      {/* Compact Header */}
      <View style={styles.header}>
        <Text style={[tokens.typography.screenTitle, { color: colors.text }]}>History</Text>
        <TouchableOpacity
          onPress={refresh}
          style={[styles.refreshBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityLabel="Refresh projects"
        >
          <Ionicons name="refresh" size={18} color={colors.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filteredProjects}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderListHeader}
        renderItem={({ item }) => (
          <ProjectCard
            project={item}
            variant="rich"
            onOpen={() => handleOpen(item)}
            onContinue={() => handleEdit(item)}
            onDelete={() => handleDelete(item)}
          />
        )}
        contentContainerStyle={styles.listContent}
        refreshing={loading}
        onRefresh={refresh}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyState,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="time-outline" size={48} color={colors.textSecondary} />
            <Text style={[styles.emptyTitle, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
              No matching projects
            </Text>
            <Text
              style={[
                styles.emptySubtitle,
                { color: colors.textSecondary, fontFamily: tokens.fonts.medium },
              ]}
            >
              {searchQuery || activeFilter !== 'all'
                ? 'Try clearing your search or filter.'
                : 'Create your first quiz video to see history.'}
            </Text>
          </View>
        }
      />
    </AppScreen>
  );
}

function CompactStat({ label, value, color }: { label: string; value: number; color: string }) {
  const { colors, tokens } = useTheme();
  return (
    <View style={styles.compactStatItem}>
      <Text style={[styles.compactStatValue, { color, fontFamily: tokens.fonts.extraBold }]}>
        {value}
      </Text>
      <Text
        style={[
          styles.compactStatLabel,
          { color: colors.textSecondary, fontFamily: tokens.fonts.semiBold },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 110,
  },
  listHeader: {
    gap: 12,
    marginBottom: 12,
  },
  compactStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  compactStatItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  compactStatValue: {
    fontSize: 17,
    lineHeight: 21,
  },
  compactStatLabel: {
    fontSize: 11,
  },
  statDivider: {
    width: 1,
    height: 26,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  emptyState: {
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  emptyTitle: {
    fontSize: 16,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
  },
});
