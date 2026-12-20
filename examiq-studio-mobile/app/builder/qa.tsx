import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { TechnicalQaReport } from '@/types';
import { resolveIconName } from '@/utils/iconUtils';

type RouteParams = {
  projectId?: string;
};

export default function QaScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [isRunning, setIsRunning] = useState(false);
  const [report, setReport] = useState<TechnicalQaReport | null>(null);

  useEffect(() => {
    if (params.projectId) {
      runQa();
    }
  }, [params.projectId]);

  const runQa = async () => {
    setIsRunning(true);
    // In real app, call TechnicalQa.runQaChecks
    await new Promise(r => setTimeout(r, 3000));
    
    const mockReport: TechnicalQaReport = {
      passed: true,
      width: 1080,
      height: 1920,
      durationMs: 45000,
      maxSilenceGapMs: 800,
      measuredLufs: -14.2,
      audioPresent: true,
      moovBeforeMdat: true,
      qaFrames: [],
      failures: [],
    };
    setReport(mockReport);
    setIsRunning(false);
  };

  const handleContinue = () => {
    router.push({ pathname: '/builder/publish', params: { projectId: params.projectId } });
  };

  const formatDuration = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const remS = s % 60;
    return `${m}:${remS.toString().padStart(2, '0')}`;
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
            <Text style={[styles.stepIndicator, { color: colors.textSecondary }]}>Technical QA</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Quality Checks</Text>
          </View>
          <TouchableOpacity 
            onPress={runQa} 
            disabled={isRunning} 
            style={[styles.runButton, isRunning && styles.runButtonDisabled]}
          >
            <Ionicons name={isRunning ? 'refresh' : 'play'} size={24} color="#FFF" />
            <Text style={styles.runButtonText}>{isRunning ? 'Running...' : 'Run QA'}</Text>
          </TouchableOpacity>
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
            <Text style={[styles.progressLabel, { color: colors.primary }]}>QA</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Publish</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {report === null ? (
            <View style={[styles.emptyState, { backgroundColor: colors.surface }]}>
              <Ionicons name="checkmark-circle-outline" size={64} color={colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Run QA Checks</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                Verify video quality before publishing
              </Text>
              <TouchableOpacity style={[styles.runButton, { backgroundColor: colors.primary, marginTop: 16 }]} onPress={runQa} disabled={isRunning}>
                <Text style={styles.runButtonText}>{isRunning ? 'Running...' : 'Run QA Checks'}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* Overall Result */}
              <View style={[
                styles.resultCard, 
                { backgroundColor: report.passed ? colors.success + '20' : colors.error + '20', borderColor: report.passed ? colors.success : colors.error }
              ]}>
                <View style={styles.resultHeader}>
                  <Ionicons name={resolveIconName(report.passed ? 'checkmark-circle' : 'close-circle')} size={32} color={report.passed ? colors.success : colors.error} />
                  <Text style={[styles.resultTitle, { color: report.passed ? colors.success : colors.error }]}>
                    {report.passed ? 'All Checks Passed' : 'Checks Failed'}
                  </Text>
                </View>

                {/* Metrics Grid */}
                <View style={styles.metricsGrid}>
                  <MetricCard 
                    label="Resolution" 
                    value={`${report.width}×${report.height}`}
                    passed={report.width === 1080 && report.height === 1920}
                    expected="1080×1920"
                  />
                  <MetricCard 
                    label="Duration" 
                    value={formatDuration(report.durationMs)}
                    passed={report.durationMs >= 15000 && report.durationMs <= 90000}
                    expected="15s - 90s"
                  />
                  <MetricCard 
                    label="Loudness" 
                    value={`${report.measuredLufs.toFixed(1)} LUFS`}
                    passed={report.measuredLufs >= -19 && report.measuredLufs <= -10}
                    expected="-19 to -10 LUFS"
                  />
                  <MetricCard 
                    label="Faststart" 
                    value={report.moovBeforeMdat ? 'Yes' : 'No'}
                    passed={report.moovBeforeMdat}
                    expected="moov before mdat"
                  />
                </View>
              </View>

              {/* Individual Checks */}
              <View style={[styles.checksCard, { backgroundColor: colors.surface }]}>
                <Text style={[styles.checksTitle, { color: colors.text }]}>Individual Checks</Text>
                <QaCheckRow label="Resolution Match" passed={report.width === 1080 && report.height === 1920} detail="Expected 1080×1920" />
                <QaCheckRow label="Duration Range" passed={report.durationMs >= 15000 && report.durationMs <= 90000} detail="15-90 seconds" />
                <QaCheckRow label="Max Silence Gap" passed={report.maxSilenceGapMs <= 1200} detail={`< 1.2s silence (got ${report.maxSilenceGapMs}ms)`} />
                <QaCheckRow label="Loudness Range" passed={report.measuredLufs >= -19 && report.measuredLufs <= -10} detail="-19 to -10 LUFS" />
                <QaCheckRow label="Audio Present" passed={report.audioPresent} detail="Audio track exists" />
                <QaCheckRow label="Faststart (moov)" passed={report.moovBeforeMdat} detail="moov before mdat" />
              </View>

              {/* Failures */}
              {report.failures.length > 0 && (
                <View style={[styles.failuresCard, { backgroundColor: colors.error + '20', borderColor: colors.error }]}>
                  <Text style={[styles.failuresTitle, { color: colors.error }]}>Failures</Text>
                  {report.failures.map((failure, i) => (
                    <Text key={i} style={[styles.failureItem, { color: colors.error }]}>• {failure}</Text>
                  ))}
                </View>
              )}

              {/* QA Frames */}
              {report.qaFrames.length > 0 && (
                <View style={[styles.framesCard, { backgroundColor: colors.surface }]}>
                  <Text style={[styles.framesTitle, { color: colors.text }]}>QA Frames</Text>
                  <Text style={[styles.framesSubtitle, { color: colors.textSecondary }]}>
                    {report.qaFrames.length} frame(s) captured for review
                  </Text>
                </View>
              )}
            </>
          )}

          {/* Continue Button */}
          <TouchableOpacity
            style={[styles.continueButton, report?.passed ? { backgroundColor: colors.primary } : { backgroundColor: colors.textSecondary }]}
            onPress={handleContinue}
            disabled={!report?.passed}
          >
            <Text style={styles.continueButtonText}>{report?.passed ? 'Continue to Publish' : 'Fix issues to continue'}</Text>
            <Ionicons name={resolveIconName('chevron-forward')} size={20} color="#FFF" />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </AppScreen>
  );
}

function MetricCard({ label, value, passed, expected }: { label: string; value: string; passed: boolean; expected: string }) {
  const { colors } = useTheme();
  return (
    <View style={[
      styles.metricCard, 
      { backgroundColor: passed ? colors.success + '15' : colors.error + '15', borderColor: passed ? colors.success : colors.error }
    ]}>
      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: passed ? colors.success : colors.error }]}>{value}</Text>
      <Text style={[styles.metricExpected, { color: colors.textSecondary }]}>Expected: {expected}</Text>
    </View>
  );
}

function QaCheckRow({ label, passed, detail }: { label: string; passed: boolean; detail: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.checkRow}>
      <View style={styles.checkLeft}>
        <Ionicons name={passed ? 'checkmark-circle' : 'close-circle'} size={20} color={passed ? colors.success : colors.error} />
        <Text style={[styles.checkLabel, { color: colors.text }]}>{label}</Text>
      </View>
      <View style={styles.checkRight}>
        <Ionicons name={passed ? 'checkmark' : 'close'} size={16} color={passed ? colors.success : colors.error} />
        <Text style={[styles.checkDetail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
    </View>
  );
}

function formatDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const remS = s % 60;
  return `${m}:${remS.toString().padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderTopWidth: 0 },
  backButton: { padding: 8 },
  headerCenter: { flex: 1 },
  stepIndicator: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  runButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#FF5BDB', borderRadius: 8 },
  runButtonDisabled: { opacity: 0.5 },
  runButtonText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
  progressContainer: { padding: 16, borderBottomWidth: 1 },
  progressBar: { height: 4, borderRadius: 2, backgroundColor: '#333', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressLabel: { fontSize: 9, fontWeight: '600' },
  content: { padding: 16, gap: 16 },
  emptyState: { flex: 1, padding: 40, alignItems: 'center', justifyContent: 'center', marginTop: 40 },
  emptyTitle: { fontSize: 18, fontWeight: '700', marginTop: 16, textAlign: 'center' },
  emptySubtitle: { fontSize: 14, marginTop: 8, textAlign: 'center', paddingHorizontal: 32 },
  resultCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  resultTitle: { fontSize: 18, fontWeight: '800' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricCard: { flex: 1, minWidth: '45%', padding: 12, borderRadius: 8, borderWidth: 1 },
  metricLabel: { fontSize: 12, marginBottom: 4 },
  metricValue: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  metricExpected: { fontSize: 10 },
  checksCard: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  checksTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  checkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  checkLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkLabel: { fontSize: 14, fontWeight: '500' },
  checkRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkDetail: { fontSize: 12 },
  failuresCard: { padding: 16, borderRadius: 12, borderWidth: 1 },
  failuresTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  failureItem: { fontSize: 14, marginBottom: 4 },
  framesCard: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  framesTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  framesSubtitle: { fontSize: 13 },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  continueButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});
