import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';
import { THEMES } from '@/constants/themes';
import { VideoProject } from '@/types';
import { StatusPill } from './StatusPill';

interface ProjectCardProps {
  project: VideoProject;
  variant?: 'compact' | 'rich';
  onOpen: () => void;
  onMenuPress?: () => void;
  onContinue?: () => void;
  onDelete?: () => void;
}

function formatDuration(sec?: number): string | null {
  if (!sec || sec <= 0) return null;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const localThumbCache = new Map<string, string>();

function getCloudinaryThumbUrl(videoPath?: string): string | null {
  const raw = String(videoPath || '').trim();
  if (!raw) return null;
  if (raw.includes('res.cloudinary.com') && raw.includes('/video/upload/')) {
    return raw
      .replace('/video/upload/', '/video/upload/so_4,w_360,h_480,c_fill,f_jpg/')
      .replace(/\.(mp4|webm|mov)(\?.*)?$/i, '.jpg$2');
  }
  return null;
}

export function ProjectCard({
  project,
  variant = 'compact',
  onOpen,
  onMenuPress,
  onContinue,
  onDelete,
}: ProjectCardProps) {
  const { colors, tokens } = useTheme();
  const themeSpec = THEMES[project.theme] || THEMES['bright-mcq'];
  const gradColors = (
    themeSpec?.palette?.backgroundGradientHex?.length >= 2
      ? themeSpec.palette.backgroundGradientHex.slice(0, 2)
      : [themeSpec?.palette?.primaryHex || '#6B34EC', '#3B1AA8']
  ) as [string, string];

  const durationText = formatDuration(project.actualDurationSec);
  const ratioText = project.outputProfile === 'long-16x9' ? '16:9' : '9:16';

  const cloudThumb = getCloudinaryThumbUrl(project.outputMp4Path);
  const [thumbUri, setThumbUri] = useState<string | null>(
    cloudThumb || (project.outputMp4Path ? localThumbCache.get(project.outputMp4Path) || null : null)
  );
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
    const mp4 = String(project.outputMp4Path || '').trim();
    if (!mp4) {
      setThumbUri(null);
      return;
    }
    const cloud = getCloudinaryThumbUrl(mp4);
    if (cloud) {
      setThumbUri(cloud);
      return;
    }
    const cached = localThumbCache.get(mp4);
    if (cached) {
      setThumbUri(cached);
      return;
    }
    if (mp4.startsWith('file://') || mp4.startsWith('/')) {
      let active = true;
      (async () => {
        try {
          const VT = require('expo-video-thumbnails');
          if (typeof VT?.getThumbnailAsync !== 'function') return;
          let res = await VT.getThumbnailAsync(mp4, { time: 4000, quality: 0.75 }).catch(() => null);
          if (!res?.uri) {
            res = await VT.getThumbnailAsync(mp4, { time: 1000, quality: 0.75 }).catch(() => null);
          }
          if (active && res?.uri) {
            localThumbCache.set(mp4, res.uri);
            setThumbUri(res.uri);
          }
        } catch {
          // fallback to theme gradient silently
        }
      })();
      return () => {
        active = false;
      };
    }
    setThumbUri(null);
  }, [project.outputMp4Path]);

  const dateText = new Date(project.createdAtEpochMs).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onOpen}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        tokens.shadows.card,
      ]}
    >
      {/* Left Video 1s Frame Thumbnail (with Theme-Gradient fallback) */}
      <LinearGradient colors={gradColors} style={styles.thumb}>
        {thumbUri && !thumbFailed ? (
          <Image
            source={{ uri: thumbUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
            onError={() => setThumbFailed(true)}
          />
        ) : null}
        <View style={styles.playCircle}>
          <Ionicons name="play" size={16} color="#FFFFFF" />
        </View>
        <View style={styles.thumbBadge}>
          <Text style={[styles.thumbBadgeText, { fontFamily: tokens.fonts.bold }]}>
            {durationText || ratioText}
          </Text>
        </View>
      </LinearGradient>

      {/* Right Content */}
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text
            style={[styles.title, { color: colors.text, fontFamily: tokens.fonts.bold }]}
            numberOfLines={1}
          >
            {project.title || project.topic || 'Untitled Quiz'}
          </Text>
          {onMenuPress && (
            <TouchableOpacity
              onPress={onMenuPress}
              hitSlop={10}
              accessibilityLabel="Project actions"
              style={styles.menuBtn}
            >
              <Ionicons name="ellipsis-vertical" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.pillsRow}>
          <StatusPill status={project.status} />
          <View
            style={[
              styles.workflowPill,
              { backgroundColor: project.workflow === 'semi' ? '#D1FAE5' : colors.primarySoft },
            ]}
          >
            <Text
              style={[
                styles.workflowText,
                {
                  color: project.workflow === 'semi' ? '#047857' : colors.primary,
                  fontFamily: tokens.fonts.bold,
                },
              ]}
            >
              {project.workflow === 'semi' ? 'Semi' : 'AI'}
            </Text>
          </View>
        </View>

        <Text
          style={[styles.metaLine, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}
          numberOfLines={1}
        >
          {project.topic || 'Quiz'} • {project.totalQuestions} Questions
        </Text>

        <Text
          style={[styles.metaLine, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}
          numberOfLines={1}
        >
          {project.mode} • {project.outputProfile}
        </Text>

        <View style={styles.footerRow}>
          <View style={styles.dateRow}>
            <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
            <Text style={[styles.dateText, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
              {dateText}
            </Text>
          </View>

          {variant === 'rich' && (
            <View style={styles.richActions}>
              {onContinue && (
                <TouchableOpacity onPress={onContinue} hitSlop={8} accessibilityLabel="Edit project">
                  <Ionicons name="create-outline" size={17} color={colors.primary} />
                </TouchableOpacity>
              )}
              {onDelete && (
                <TouchableOpacity onPress={onDelete} hitSlop={8} accessibilityLabel="Delete project">
                  <Ionicons name="trash-outline" size={17} color={colors.error} />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
    marginBottom: 12,
  },
  thumb: {
    width: 78,
    height: 102,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  playCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBadge: {
    position: 'absolute',
    bottom: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  thumbBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
  },
  body: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  title: {
    flex: 1,
    fontSize: 15,
  },
  menuBtn: {
    padding: 2,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 2,
  },
  workflowPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  workflowText: {
    fontSize: 10,
  },
  metaLine: {
    fontSize: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 11,
  },
  richActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
