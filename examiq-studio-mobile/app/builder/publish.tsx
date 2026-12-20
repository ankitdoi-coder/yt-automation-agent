import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { SocialPlatform, PrivacyStatus, PublishReceipt } from '@/types';
import { PlatformCheckbox } from '@/components/PlatformCheckbox';
import { youtubePublisher } from '@/services/api/youtube';
import { metaPublisher } from '@/services/api/meta';
import { zernioPublisher } from '@/services/api/zernio';
import { projectRepository } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';

type RouteParams = {
  projectId?: string;
  platform?: SocialPlatform;
};

export default function PublishScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [isPublishing, setIsPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentPlatform, setCurrentPlatform] = useState<SocialPlatform | null>(null);
  const [results, setResults] = useState<PublishReceipt[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatform[]>(
    params.platform ? [params.platform] : ['youtube', 'facebook', 'instagram']
  );
  const [title, setTitle] = useState('My GK Quiz');
  const [description, setDescription] = useState('Test your knowledge with this GK quiz!');
  const [tags, setTags] = useState(['GK', 'Quiz', 'Education', 'India']);
  const [privacyStatus, setPrivacyStatus] = useState<PrivacyStatus>('public');
  const [postEngagementComment, setPostEngagementComment] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [serverPlatforms, setServerPlatforms] = useState<{ youtube: boolean; facebook: boolean; instagram: boolean; zernio: boolean } | null>(null);
  const [serverJobId, setServerJobId] = useState<string>('');
  const [projectVideoPath, setProjectVideoPath] = useState<string>('');

  const availablePlatforms: SocialPlatform[] = ['youtube', 'facebook', 'instagram'];

  useEffect(() => {
    serverClient.isConfigured().then(async (configured) => {
      if (configured) {
        try {
          const status = await serverClient.getPublishStatus();
          setServerPlatforms(status);
        } catch {
          // ignore
        }
      }
    });
    if (params.projectId) {
      const proj = projectRepository.getById(params.projectId);
      if (proj) {
        setTitle(`${proj.title || proj.topic} | GK Quiz #Shorts`);
        if (proj.outputMp4Path) setProjectVideoPath(proj.outputMp4Path);
        try {
          const meta = proj.metadataJson ? JSON.parse(proj.metadataJson) : {};
          if (meta.lastJobId) setServerJobId(String(meta.lastJobId));
        } catch {
          // ignore
        }
      }
    }
  }, [params.projectId]);

  const isYouTubeAvailable = Boolean(serverPlatforms?.youtube || youtubePublisher.isAuthenticated());
  const isFacebookAvailable = Boolean(serverPlatforms?.facebook || metaPublisher.isFacebookConfigured() || (zernioPublisher.isConfigured() && Boolean(zernioPublisher.fbAccountId)));
  const isInstagramAvailable = Boolean(serverPlatforms?.instagram || metaPublisher.isInstagramConfigured() || (zernioPublisher.isConfigured() && Boolean(zernioPublisher.igAccountId)));

  const platformAvailability: Record<SocialPlatform, boolean> = {
    youtube: isYouTubeAvailable,
    facebook: isFacebookAvailable,
    instagram: isInstagramAvailable,
    zernio: Boolean(serverPlatforms?.zernio || zernioPublisher.isConfigured()),
    export_bundle_telegram: false,
  };

  const handlePublish = async () => {
    if (selectedPlatforms.length === 0) return;

    setIsPublishing(true);
    setProgress(0);
    setError(null);
    setResults([]);

    const receipts: PublishReceipt[] = [];

    try {
      const hasServer = await serverClient.isConfigured();
      if (hasServer && (serverJobId || projectVideoPath)) {
        setCurrentPlatform(selectedPlatforms[0]);
        let publishJobId = serverJobId;
        let publishVideoUrl: string | undefined;

        if (!publishJobId && projectVideoPath) {
          if (/^https?:\/\//i.test(projectVideoPath)) {
            publishVideoUrl = projectVideoPath;
          } else {
            const filename = projectVideoPath.split('/').pop() || 'video.mp4';
            const up = await serverClient.uploadVideoForPublish(projectVideoPath, filename);
            publishJobId = up.jobId;
          }
        }

        const res = await serverClient.publishVideo({
          jobId: publishJobId || undefined,
          videoUrl: publishVideoUrl,
          title,
          description,
          tags,
          privacyStatus,
          platforms: selectedPlatforms,
          firstComment: postEngagementComment ? 'आज के क्विज़ में आपका स्कोर क्या रहा? कमेंट में बताएं!' : undefined,
        });

        for (const platform of selectedPlatforms) {
          const item = res.results?.[platform];
          const ok = Boolean(item?.success);
          receipts.push({
            platform,
            remoteId: ok ? (item?.id || `${platform}_${Date.now()}`) : '',
            remoteUrl: item?.url || (ok ? `https://${platform}.com` : ''),
            privacyObserved: privacyStatus,
            publishedAtEpochMs: Date.now(),
            warnings: !ok && item?.error ? [String(item.error)] : [],
          });
        }
        setResults(receipts);
        setProgress(1);
        if (params.projectId) {
          const proj = projectRepository.getById(params.projectId);
          if (proj) {
            projectRepository.update({ ...proj, status: 'published', updatedAtEpochMs: Date.now() });
          }
        }
        const successPlatform = selectedPlatforms[0];
        router.replace({
          pathname: '/celebration',
          params: { platform: successPlatform, title },
        });
        return;
      }

      throw new Error('Connect your Oracle Backend Server in Settings and render the video first to publish.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsPublishing(false);
      setCurrentPlatform(null);
    }
  };

  const togglePlatform = (platform: SocialPlatform) => {
    if (!platformAvailability[platform]) return;
    setSelectedPlatforms(prev => 
      prev.includes(platform) 
        ? prev.filter(p => p !== platform) 
        : [...prev, platform]
    );
  };

  return (
    <AppScreen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={28} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={[styles.stepIndicator, { color: colors.textSecondary }]}>Publish Video</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Publish</Text>
          </View>
          <View style={{ width: 48 }} />
        </View>

        {/* Progress Bar */}
        <View style={[styles.progressContainer, { backgroundColor: colors.surface }]}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { backgroundColor: colors.primary, width: '100%' }]} />
          </View>
          <View style={styles.progressLabels}>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Topic</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Mode</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Theme</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Preview</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Render</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>QA</Text>
            <Text style={[styles.progressLabel, { color: colors.primary }]}>Publish</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Platform Selection */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Select Platforms</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
              Choose where to publish your video
            </Text>

            <PlatformCheckbox
              platform="youtube"
              label="YouTube"
              subtitle={isYouTubeAvailable ? 'Shorts / Video' : 'Not configured'}
              icon="play-circle"
              isSelected={selectedPlatforms.includes('youtube')}
              onCheckedChange={() => togglePlatform('youtube')}
              enabled={isYouTubeAvailable}
            />

            <PlatformCheckbox
              platform="facebook"
              label="Facebook"
              subtitle={isFacebookAvailable ? 'Reels / Feed' : 'Not configured'}
              icon="logo-facebook"
              isSelected={selectedPlatforms.includes('facebook')}
              onCheckedChange={() => togglePlatform('facebook')}
              enabled={isFacebookAvailable}
            />

            <PlatformCheckbox
              platform="instagram"
              label="Instagram"
              subtitle={isInstagramAvailable ? 'Reels / Feed / Carousel' : 'Not configured'}
              icon="logo-instagram"
              isSelected={selectedPlatforms.includes('instagram')}
              onCheckedChange={() => togglePlatform('instagram')}
              enabled={isInstagramAvailable}
            />
          </View>

          {/* Video Details */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Video Details</Text>

            <TextInput
              style={[styles.textInput, { backgroundColor: colors.background, color: colors.text }]}
              placeholder="Video Title"
              placeholderTextColor={colors.textSecondary}
              value={title}
              onChangeText={setTitle}
            />

            <TextInput
              style={[styles.textInput, { backgroundColor: colors.background, color: colors.text }]}
              placeholder="Description"
              placeholderTextColor={colors.textSecondary}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
            />

            <TextInput
              style={[styles.textInput, { backgroundColor: colors.background, color: colors.text }]}
              placeholder="Tags (comma separated)"
              placeholderTextColor={colors.textSecondary}
              value={tags.join(', ')}
              onChangeText={text => setTags(text.split(',').map(t => t.trim()).filter(t => t.length > 0))}
              multiline
              numberOfLines={2}
            />
          </View>

          {/* Privacy & Settings */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Privacy & Settings</Text>

            <TouchableOpacity style={styles.dropdownButton}>
              <Text style={[styles.dropdownLabel, { color: colors.text }]}>Privacy</Text>
              <Text style={[styles.dropdownValue, { color: colors.text }]}>{privacyStatus.charAt(0).toUpperCase() + privacyStatus.slice(1)}</Text>
              <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.settingRow} onPress={() => setPostEngagementComment(!postEngagementComment)}>
              <View style={styles.settingLeft}>
                <Ionicons name="chatbubble" size={22} color={colors.textSecondary} />
                <Text style={[styles.settingLabel, { color: colors.text }]}>Post engagement comment</Text>
              </View>
              <View style={[
                styles.toggleTrack,
                postEngagementComment && { backgroundColor: colors.primary }
              ]}>
                <View style={[
                  styles.toggleThumb,
                  postEngagementComment && styles.toggleThumbOn
                ]} />
              </View>
            </TouchableOpacity>
          </View>

          {/* Error Banner */}
          {error ? (
            <View style={[styles.resultCard, { backgroundColor: colors.error + '15', borderColor: colors.error, marginBottom: 0 }]}>
              <Text style={{ color: colors.error, fontSize: 13, fontWeight: '600' }}>{error}</Text>
            </View>
          ) : null}

          {/* Publish Button */}
          <TouchableOpacity
            style={[
              styles.publishButton,
              isPublishing ? { backgroundColor: colors.textSecondary } : 
              selectedPlatforms.length > 0 ? { backgroundColor: colors.primary } : { backgroundColor: colors.textSecondary }
            ]}
            onPress={handlePublish}
            disabled={isPublishing || selectedPlatforms.length === 0}
          >
            {isPublishing ? (
              <>
                <Ionicons name="sync" size={20} color="#FFF" />
                <Text style={styles.publishButtonText}>Publishing... {Math.round(progress * 100)}%</Text>
              </>
            ) : (
              <>
                <Ionicons name="send" size={20} color="#FFF" />
                <Text style={styles.publishButtonText}>Publish to {selectedPlatforms.length} Platform(s)</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Results */}
          {results.length > 0 && (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Publish Results</Text>
              {results.map((item) => (
                <View
                  key={item.platform}
                  style={[
                    styles.resultCard,
                    item.remoteId
                      ? { backgroundColor: colors.success + '15', borderColor: colors.success }
                      : { backgroundColor: colors.error + '15', borderColor: colors.error },
                  ]}
                >
                  <View style={styles.resultRow}>
                    <View style={styles.resultLeft}>
                      <Ionicons
                        name={item.remoteId ? 'checkmark-circle' : 'close-circle'}
                        size={24}
                        color={item.remoteId ? colors.success : colors.error}
                      />
                      <Text style={[styles.resultPlatform, { color: colors.text }]}>
                        {item.platform.charAt(0).toUpperCase() + item.platform.slice(1)}
                      </Text>
                    </View>
                    {item.remoteId ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                    ) : null}
                  </View>
                  {item.remoteUrl ? (
                    <Text style={[styles.resultUrl, { color: colors.textSecondary }]}>{item.remoteUrl}</Text>
                  ) : null}
                  {item.commentPostedId ? (
                    <Text style={[styles.resultComment, { color: colors.info }]}>💬 Comment posted</Text>
                  ) : null}
                  {item.warnings && item.warnings.length > 0 ? (
                    <Text style={[styles.resultWarning, { color: colors.warning }]}>⚠ {item.warnings[0]}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}

          {/* Download Button */}
          {!isPublishing && results.length > 0 && results.every(r => r.remoteId) && (
            <TouchableOpacity
              style={[styles.downloadButton, { backgroundColor: colors.primary }]}
              onPress={() => router.replace({ pathname: '/celebration', params: { platform: selectedPlatforms[0], title } })}
            >
              <Ionicons name="trophy" size={24} color="#FFF" />
              <Text style={styles.downloadButtonText}>View Celebration 🎉</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderTopWidth: 0 },
  backButton: { padding: 8 },
  headerCenter: { flex: 1 },
  stepIndicator: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  progressContainer: { padding: 16, borderBottomWidth: 1 },
  progressBar: { height: 4, borderRadius: 2, backgroundColor: '#333', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressLabel: { fontSize: 9, fontWeight: '600' },
  content: { padding: 16, gap: 16 },
  card: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  sectionSubtitle: { fontSize: 14, marginBottom: 16 },
  textInput: { minHeight: 50, padding: 16, borderRadius: 12, fontSize: 16, lineHeight: 24, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 12 },
  dropdownButton: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, backgroundColor: '#1E1E1E', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 12 },
  dropdownLabel: { fontSize: 12, marginBottom: 2 },
  dropdownValue: { fontSize: 16, fontWeight: '600' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingLabel: { fontSize: 14, fontWeight: '500' },
  toggleTrack: { width: 52, height: 28, borderRadius: 14, backgroundColor: '#333' },
  toggleThumbOn: { transform: [{ translateX: 24 }] },
  toggleThumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFF', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4 },
  publishButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  publishButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
  resultCard: { padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 12 },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  resultLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resultPlatform: { fontSize: 16, fontWeight: '600' },
  resultUrl: { fontSize: 12, marginTop: 8 },
  resultComment: { fontSize: 12, marginTop: 8 },
  resultWarning: { fontSize: 12, marginTop: 8 },
  downloadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    marginTop: 16,
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  downloadButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});
