import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { useTheme } from '@/hooks/useTheme';
import { ProgressRing } from '@/components/ProgressRing';
import { resolveIconName } from '@/utils/iconUtils';
import { projectRepository, quizQuestionRepository } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';

type RouteParams = {
  projectId?: string;
};

export default function RenderScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('Initializing...');
  const [stepIndex, setStepIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [outputPath, setOutputPath] = useState('');
  const [renderJobId, setRenderJobId] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const steps = [
    { name: 'Preparing frames', key: 'preparing_frames' },
    { name: 'Rendering slides', key: 'rendering_slides' },
    { name: 'Generating audio', key: 'generating_audio' },
    { name: 'Aligning segments', key: 'aligning_segments' },
    { name: 'Composing video', key: 'composing_video' },
    { name: 'Normalizing audio', key: 'normalizing_audio' },
    { name: 'Finalizing', key: 'finalizing' },
  ];

  useEffect(() => {
    if (params.projectId) {
      startRendering();
    }
  }, [params.projectId]);

  const startRendering = async () => {
    setProgress(0.05);
    setStepIndex(0);
    setIsComplete(false);
    setIsError(false);
    setCurrentStep('Connecting to render server...');

    try {
      const hasServer = await serverClient.isConfigured();
      if (!hasServer) {
        throw new Error('Backend Server URL not configured. Go to Settings -> Backend Server to connect your Oracle VM.');
      }
      if (!params.projectId) {
        throw new Error('Missing projectId');
      }

      const project = projectRepository.getById(params.projectId);
      if (!project) {
        throw new Error('Project not found');
      }
      const questions = quizQuestionRepository.getByProjectId(params.projectId);
      if (!questions || questions.length === 0) {
        throw new Error('No questions found for this project. Generate questions first.');
      }

      setStepIndex(1);
      setCurrentStep('Queuing video render on server...');
      const { jobId } = await serverClient.startRender({
        topic: project.topic,
        language: project.languageCode || 'hi',
        theme: project.theme,
        profile: project.outputProfile,
        questions,
        voiceScript: project.voiceScript,
      });

      setRenderJobId(jobId);

      // Poll job status until completed or failed
      while (true) {
        await new Promise((r) => setTimeout(r, 1500));
        const job = await serverClient.getJobStatus(jobId);
        const pct = Math.max(0.05, Math.min(1, Number(job.progress) || 0));
        setProgress(pct);
        setCurrentStep(job.currentStep || 'Rendering...');
        setStepIndex(Math.min(steps.length - 1, Math.floor(pct * steps.length)));

        if (job.status === 'completed') {
          let prevMeta: Record<string, any> = {};
          try {
            prevMeta = project.metadataJson ? JSON.parse(project.metadataJson) : {};
          } catch {
            prevMeta = {};
          }
          projectRepository.update({
            ...project,
            status: 'approved',
            outputMp4Path: job.downloadUrl || jobId,
            metadataJson: JSON.stringify({ ...prevMeta, lastJobId: jobId }),
            updatedAtEpochMs: Date.now(),
          });
          setProgress(1);
          setStepIndex(steps.length - 1);
          setCurrentStep('Complete');
          setOutputPath(job.downloadUrl || `/api/videos/${jobId}/download`);
          setIsComplete(true);
          break;
        }
        if (job.status === 'failed') {
          throw new Error(job.error || 'Server render failed');
        }
      }
    } catch (err: any) {
      setIsError(true);
      setErrorMessage(err?.message || 'Rendering failed');
    }
  };

  const handleRetry = () => {
    setIsError(false);
    setErrorMessage('');
    startRendering();
  };

  const handleContinue = () => {
    router.push({ pathname: '/builder/qa', params: { projectId: params.projectId, jobId: renderJobId } });
  };

  const handleDownload = async () => {
    if (!renderJobId && !outputPath) return;
    if (saveState !== 'idle') return;
    setSaveState('saving');
    try {
      const isDirectCloudUrl = /^https?:\/\//i.test(outputPath);
      const dlTarget = isDirectCloudUrl
        ? { url: outputPath, headers: {} as Record<string, string> }
        : await serverClient.getDownloadInfo(renderJobId);
      const localUri = `${FileSystem.documentDirectory || FileSystem.cacheDirectory}examiq_${renderJobId || Date.now()}.mp4`;
      const result = await FileSystem.downloadAsync(dlTarget.url, localUri, { headers: dlTarget.headers });
      if (result.status !== 200) {
        throw new Error(`Download failed (HTTP ${result.status})`);
      }

      const perm = await MediaLibrary.requestPermissionsAsync();
      if (perm.granted) {
        await MediaLibrary.saveToLibraryAsync(result.uri);
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri);
      }
      setSaveState('saved');
    } catch (err: any) {
      setSaveState('idle');
      Alert.alert('Download Error', err?.message || 'Could not download video');
    }
  };

  return (
    <AppScreen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface }]}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name={resolveIconName('chevron-back')} size={28} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={[styles.stepIndicator, { color: colors.textSecondary }]}>Rendering Video</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Video Generation</Text>
          </View>
          {isComplete && (
            <TouchableOpacity onPress={handleDownload} style={styles.downloadButton} disabled={saveState !== 'idle'}>
              <Ionicons
                name={saveState === 'saved' ? 'checkmark-circle' : resolveIconName('download')}
                size={24}
                color={saveState === 'saved' ? colors.success : colors.text}
              />
            </TouchableOpacity>
          )}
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
            <Text style={[styles.progressLabel, { color: colors.primary }]}>Preview</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Render</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>QA</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Publish</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Main Progress Ring */}
          <View style={[styles.mainProgressCard, { backgroundColor: colors.surface }]}>
            <ProgressRing
              progress={progress}
              size={180}
              strokeWidth={10}
              progressColor={colors.primary}
              trackColor={colors.border}
              showPercentage={true}
              label={isComplete ? 'Complete!' : currentStep}
              animated={true}
              duration={300}
            />
            <Text style={[styles.progressStepText, { color: colors.textSecondary }]}>{currentStep}</Text>
            <Text style={[styles.progressPercentText, { color: colors.primary }]}>{Math.round(progress * 100)}%</Text>
          </View>

          {/* Step Indicators */}
          <View style={[styles.stepsCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.stepsTitle, { color: colors.text }]}>Rendering Steps</Text>
            {steps.map((step, index) => (
              <View key={step.key} style={styles.stepRow}>
                <View style={[
                  styles.stepIndicator,
                  index < stepIndex && styles.stepCompleted,
                  index === stepIndex && styles.stepCurrent,
                ]}>
                  {index < stepIndex ? (
                    <Ionicons name={resolveIconName('checkmark')} size={16} color={colors.success} />
                  ) : index === stepIndex ? (
                    <Ionicons name={resolveIconName('ellipsis-horizontal')} size={16} color={colors.primary} />
                  ) : (
                    <Text style={[styles.stepNumber, { color: colors.textSecondary }]}>{index + 1}</Text>
                  )}
                </View>
                <Text style={[
                  styles.stepName,
                  index < stepIndex && styles.stepNameCompleted,
                  index === stepIndex && styles.stepNameCurrent,
                ]}>
                  {step.name}
                </Text>
              </View>
            ))}
          </View>

          {/* Error State */}
          {isError && (
            <View style={[styles.errorCard, { backgroundColor: colors.error + '20', borderColor: colors.error }]}>
              <Text style={[styles.errorTitle, { color: colors.error }]}>Rendering Failed</Text>
              <Text style={[styles.errorMessage, { color: colors.text }]}>{errorMessage}</Text>
              <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={handleRetry}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Complete State */}
          {isComplete && (
            <View style={[styles.completeCard, { backgroundColor: colors.success + '20', borderColor: colors.success }]}>
            <View style={styles.completeIcon}>
              <Ionicons name={resolveIconName('checkmark-circle')} size={48} color={colors.success} />
            </View>
              <Text style={[styles.completeTitle, { color: colors.success }]}>Video Ready!</Text>
              <Text style={[styles.completePath, { color: colors.textSecondary }]}>Output: {outputPath}</Text>
              <View style={styles.completeActions}>
                <TouchableOpacity
                  style={[styles.actionButton, {
                    backgroundColor: saveState === 'saved' ? colors.success : colors.primary,
                    opacity: saveState === 'saving' ? 0.7 : 1,
                  }]}
                  onPress={handleDownload}
                  disabled={saveState !== 'idle'}
                >
                  <Ionicons
                    name={saveState === 'saved' ? 'checkmark-circle' : saveState === 'saving' ? 'cloud-download' : resolveIconName('download')}
                    size={20}
                    color="#FFF"
                  />
                  <Text style={styles.actionButtonText}>
                    {saveState === 'saving' ? 'Saving...' : saveState === 'saved' ? 'Saved ✓' : 'Save Video'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.secondary }]} onPress={handleContinue}>
                  <Ionicons name={resolveIconName('checkmark')} size={20} color="#FFF" />
                  <Text style={styles.actionButtonText}>Continue to QA</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Retry/Continue Buttons */}
          {(!isComplete && !isError) && (
            <TouchableOpacity style={[styles.continueButton, { backgroundColor: colors.textSecondary }]} disabled>
              <Text style={styles.continueButtonText}>Complete rendering to continue</Text>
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
  downloadButton: { padding: 8 },
  stepIndicator: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  progressContainer: { padding: 16, borderBottomWidth: 1 },
  progressBar: { height: 4, borderRadius: 2, backgroundColor: '#333', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressLabel: { fontSize: 9, fontWeight: '600' },
  content: { padding: 16, gap: 16 },
  mainProgressCard: { padding: 24, borderRadius: 16, alignItems: 'center' },
  progressStepText: { marginTop: 16, fontSize: 16, fontWeight: '600' },
  progressPercentText: { marginTop: 4, fontSize: 14, fontWeight: '700' },
  stepsCard: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  stepsTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  stepCompleted: { backgroundColor: '#22C55E' },
  stepCurrent: { backgroundColor: '#FF5BDB' },
  stepNumber: { fontSize: 12, fontWeight: '700' },
  stepName: { fontSize: 14, flex: 1 },
  stepNameCompleted: { color: '#888', textDecorationLine: 'line-through' },
  stepNameCurrent: { fontWeight: '600' },
  errorCard: { padding: 16, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  errorTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  errorMessage: { fontSize: 14, flex: 1 },
  retryButton: { marginTop: 8, padding: 12, borderRadius: 8, alignSelf: 'flex-start' },
  retryButtonText: { color: '#FFF', fontWeight: '600' },
  completeCard: { padding: 24, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
  completeIcon: { marginBottom: 12 },
  completeTitle: { fontSize: 20, fontWeight: '800', marginBottom: 8 },
  completePath: { fontSize: 13, textAlign: 'center', marginBottom: 16 },
  completeActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, borderRadius: 8, flex: 1 },
  actionButtonText: { color: '#FFF', fontWeight: '600', fontSize: 14 },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 32,
  },
  continueButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});
