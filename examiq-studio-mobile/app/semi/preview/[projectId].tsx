import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { File } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';
import { projectRepository } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';
import { VideoProject } from '@/types';

type RouteParams = {
  projectId?: string;
};

export default function VideoPreviewScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();

  const [project, setProject] = useState<VideoProject | null>(null);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [isRemote, setIsRemote] = useState(false);
  const [fileMissing, setFileMissing] = useState(false);
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [fileExt, setFileExt] = useState('MP4');
  const [durationSec, setDurationSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authHeaders, setAuthHeaders] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    (async () => {
      if (!params.projectId) return;
      const found = projectRepository.getById(params.projectId);
      if (!active) return;
      setProject(found);

      if (!found?.outputMp4Path) {
        setFileMissing(true);
        return;
      }

      const rawPath = found.outputMp4Path.trim();
      const lower = rawPath.toLowerCase();
      setFileExt(lower.endsWith('.webm') ? 'WebM' : 'MP4');

      if (/^https?:\/\//i.test(rawPath)) {
        setIsRemote(true);
        setResolvedUrl(rawPath);
        setFileMissing(false);
      } else if (rawPath.startsWith('/api/')) {
        const cfg = await serverClient.getConfig();
        if (!active) return;
        setIsRemote(true);
        setResolvedUrl(`${cfg.url}${rawPath}`);
        if (cfg.token) setAuthHeaders({ Authorization: `Bearer ${cfg.token}` });
        setFileMissing(false);
      } else {
        setIsRemote(false);
        try {
          const f = new File(rawPath);
          if (!f.exists) {
            setFileMissing(true);
            return;
          }
          setResolvedUrl(rawPath);
          setFileMissing(false);
          setFileSizeBytes(f.size || 0);
        } catch {
          setFileMissing(true);
        }
      }

      if (found.actualDurationSec) {
        setDurationSec(found.actualDurationSec);
      } else if (found.metadataJson) {
        try {
          const meta = JSON.parse(found.metadataJson);
          if (meta?.recInfo?.durationMs) {
            setDurationSec(Math.round(Number(meta.recInfo.durationMs) / 1000));
          }
        } catch {
          // ignore
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [params.projectId]);

  const videoSource =
    !fileMissing && resolvedUrl
      ? Object.keys(authHeaders).length > 0
        ? { uri: resolvedUrl, headers: authHeaders }
        : resolvedUrl
      : null;

  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    const sub = player.addListener('playingChange', ({ isPlaying: playing }) => {
      setIsPlaying(playing);
    });
    const loadSub = player.addListener('sourceLoad', (payload) => {
      if (payload?.duration && Number.isFinite(payload.duration)) {
        setDurationSec(Math.round(payload.duration));
      }
    });
    return () => {
      sub.remove();
      loadSub.remove();
    };
  }, [player]);

  const ensureLocalFileUri = async (): Promise<string> => {
    if (!resolvedUrl) throw new Error('No video URL');
    if (!isRemote) return resolvedUrl;
    const ext = fileExt === 'WebM' ? 'webm' : 'mp4';
    const localUri = `${FileSystemLegacy.cacheDirectory}preview_${project?.id || Date.now()}.${ext}`;
    const res = await FileSystemLegacy.downloadAsync(resolvedUrl, localUri, { headers: authHeaders });
    if (res.status !== 200) {
      throw new Error(`Download failed (HTTP ${res.status})`);
    }
    return res.uri;
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  };

  const handleShare = async () => {
    if (!resolvedUrl || fileMissing) return;
    setSaving(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Unavailable', 'Sharing is not available on this device.');
        return;
      }
      const localUri = await ensureLocalFileUri();
      await Sharing.shareAsync(localUri, {
        mimeType: fileExt === 'WebM' ? 'video/webm' : 'video/mp4',
      });
    } catch (err: any) {
      Alert.alert('Share Failed', err?.message || 'Could not share video');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveToGallery = async () => {
    if (!resolvedUrl || fileMissing) return;
    setSaving(true);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Allow media/storage permission to save videos to your Gallery.');
        return;
      }
      const localUri = await ensureLocalFileUri();
      await MediaLibrary.saveToLibraryAsync(localUri);
      Alert.alert('Saved to Gallery!', `${fileExt} video saved to your phone Gallery / Movies.`);
    } catch (err: any) {
      if (fileExt === 'WebM') {
        Alert.alert(
          'Gallery Rejected WebM',
          'Android Gallery/MediaStore often rejects WebM files. Use Share to send it directly to YouTube, WhatsApp, or Files.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Share Instead', onPress: handleShare },
          ]
        );
      } else {
        Alert.alert('Save Failed', err?.message || 'Could not save to Gallery. Try Share instead.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = () => {
    if (!project) return;
    router.push({ pathname: '/builder/publish', params: { projectId: project.id } });
  };

  const handleRegenerate = () => {
    if (!project) return;
    if (project.workflow === 'semi') {
      router.replace({ pathname: '/semi/[projectId]', params: { projectId: project.id } });
    } else {
      router.replace({ pathname: '/builder/topic', params: { projectId: project.id } });
    }
  };

  const sizeLabel =
    fileSizeBytes > 0
      ? `${(fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`
      : isRemote
      ? 'Cloud CDN'
      : 'Unknown';

  return (
    <AppScreen edges={['top', 'bottom']}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
          {project?.title || 'Video Preview'}
        </Text>
        <TouchableOpacity onPress={handleRegenerate} style={styles.editBtn}>
          <Ionicons name="create-outline" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {fileMissing ? (
          <View style={[styles.missingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="film-outline" size={56} color={colors.textSecondary} />
            <Text style={[styles.missingTitle, { color: colors.text }]}>Video File Missing</Text>
            <Text style={[styles.missingDesc, { color: colors.textSecondary }]}>
              The rendered video file is not available. Tap Regenerate to create it again.
            </Text>
            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: colors.primary }]} onPress={handleRegenerate}>
              <Ionicons name="refresh" size={18} color="#FFF" />
              <Text style={styles.primaryBtnText}>Regenerate Video</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* 9:16 Video Player */}
            <View style={styles.playerCard}>
              <VideoView
                player={player}
                style={styles.videoView}
                nativeControls
                contentFit="contain"
              />
            </View>

            {/* Metadata Pills */}
            <View style={[styles.metaCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textSecondary }]}>Format</Text>
                <Text style={[styles.metaValue, { color: colors.text }]}>{fileExt}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textSecondary }]}>Duration</Text>
                <Text style={[styles.metaValue, { color: colors.text }]}>
                  {durationSec > 0 ? `${durationSec}s` : '—'}
                </Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textSecondary }]}>Source</Text>
                <Text style={[styles.metaValue, { color: colors.text }]}>{sizeLabel}</Text>
              </View>
            </View>

            {/* Play/Pause Quick Toggle */}
            <TouchableOpacity
              style={[styles.secondaryBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={handleTogglePlay}
            >
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={18} color={colors.primary} />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                {isPlaying ? 'Pause' : 'Play Video'}
              </Text>
            </TouchableOpacity>

            {/* Download & Share */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.primary, flex: 1 }]}
                onPress={handleSaveToGallery}
                disabled={saving}
              >
                <Ionicons name="download-outline" size={18} color="#FFF" />
                <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Download'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: '#10B981', flex: 1 }]}
                onPress={handleShare}
                disabled={saving}
              >
                <Ionicons name="share-social-outline" size={18} color="#FFF" />
                <Text style={styles.primaryBtnText}>Share</Text>
              </TouchableOpacity>
            </View>

            {/* Publish on YouTube / FB / IG */}
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: '#DC2626' }]}
              onPress={handlePublish}
            >
              <Ionicons name="logo-youtube" size={18} color="#FFF" />
              <Text style={styles.primaryBtnText}>Publish to YouTube / FB / IG</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.secondaryBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={handleRegenerate}
            >
              <Ionicons name="refresh" size={18} color={colors.primary} />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Edit Quiz / Regenerate</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: { padding: 6 },
  editBtn: { padding: 6 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  playerCard: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
    borderRadius: 18,
    overflow: 'hidden',
  },
  videoView: {
    width: '100%',
    maxWidth: 320,
    aspectRatio: 9 / 16,
  },
  metaCard: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  metaItem: { alignItems: 'center', gap: 4 },
  metaLabel: { fontSize: 11, fontWeight: '600' },
  metaValue: { fontSize: 15, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  primaryBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700' },
  missingCard: {
    padding: 28,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    gap: 12,
    marginTop: 24,
  },
  missingTitle: { fontSize: 18, fontWeight: '800' },
  missingDesc: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
});
