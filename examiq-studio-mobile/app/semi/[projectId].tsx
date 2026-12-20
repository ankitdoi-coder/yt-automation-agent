import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Asset } from 'expo-asset';
import { Directory, File, FileHandle, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useKeepAwake } from 'expo-keep-awake';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';
import { projectRepository, secureStorage } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';
import { useProjectStore } from '@/stores/projectStore';
import { QuizDifficulty, QuizLanguageCode, SemiProjectState, VideoProject } from '@/types';

const NativeWebView = WebView as unknown as React.ComponentType<any>;

type RouteParams = {
  projectId?: string;
};

type ActiveTransfer = {
  id: string;
  name: string;
  mime: string;
  size: number;
  tempFile: File;
  handle: FileHandle;
  receivedBytes: number;
};

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function KeepAwakeGuard() {
  useKeepAwake();
  return null;
}

export default function SemiAutomationScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const [isFocused, setIsFocused] = useState(true);
  const { colors } = useTheme();
  const updateProjectInStore = useProjectStore((s) => s.updateProject);

  const webViewRef = useRef<WebView>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const projectRef = useRef<VideoProject | null>(null);
  const transfersRef = useRef<Map<string, ActiveTransfer>>(new Map());
  const isRecordingRef = useRef(false);

  const [html, setHtml] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [project, setProject] = useState<VideoProject | null>(null);
  const [recBanner, setRecBanner] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );

  // Load project from SQLite
  useEffect(() => {
    if (!params.projectId) {
      setLoadError('Missing project ID');
      return;
    }
    const found = projectRepository.getById(params.projectId);
    if (!found) {
      setLoadError('Project not found');
      return;
    }
    projectRef.current = found;
    setProject(found);
  }, [params.projectId]);

  // Load bundled HTML asset
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const asset = Asset.fromModule(require('../../assets/semi/quiz-maker.html'));
        await asset.downloadAsync();
        const uri = asset.localUri || asset.uri;
        if (!uri) throw new Error('Unable to resolve quiz-maker.html asset URI');
        const content = await FileSystemLegacy.readAsStringAsync(uri);
        if (active) setHtml(content);
      } catch (err: any) {
        if (active) setLoadError(err?.message || 'Failed to load Semi Automation HTML');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Cleanup debounce timer & open file transfers on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      for (const tr of transfersRef.current.values()) {
        try {
          tr.handle.close();
        } catch {
          // ignore
        }
        try {
          if (tr.tempFile.exists) tr.tempFile.delete();
        } catch {
          // ignore
        }
      }
      transfersRef.current.clear();
    };
  }, []);

  // Handle app going to background during real-time recording
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && isRecordingRef.current) {
        isRecordingRef.current = false;
        setRecBanner(false);
        webViewRef.current?.injectJavaScript(`
          (function() {
            try {
              var rx = document.getElementById('rx');
              if (rx) rx.click();
            } catch (e) {}
          })();
          true;
        `);
        Alert.alert(
          'Recording Stopped',
          'Recording is real time and was stopped because the app went to background. Please keep the app open and screen on until it finishes.'
        );
      }
    });
    return () => sub.remove();
  }, []);

  // Android hardware back button handling
  useEffect(() => {
    if (!isFocused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          (function() {
            try {
              var rec = document.getElementById('rec');
              if (rec && !rec.hidden) {
                var rx = document.getElementById('rx');
                if (rx) { rx.click(); return true; }
              }
              var play = document.getElementById('play');
              if (play && !play.hidden) {
                var bx = document.getElementById('bx');
                if (bx) { bx.click(); return true; }
              }
            } catch (e) {}
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'exit' }));
            }
            return true;
          })();
          true;
        `);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isFocused]);

  // Inject per-project localStorage BEFORE page scripts run + recording start hook
  const beforeContentLoadedScript = useMemo(() => {
    const qvmStr = project?.semiState?.qvm ? JSON.stringify(project.semiState.qvm) : null;
    const qvzStr = project?.semiState?.qvz ? JSON.stringify(project.semiState.qvz) : null;

    return `
      (function() {
        try {
          var qvmVal = ${qvmStr ? JSON.stringify(qvmStr) : 'null'};
          var qvzVal = ${qvzStr ? JSON.stringify(qvzStr) : 'null'};
          if (qvmVal !== null) localStorage.setItem('qvm', qvmVal);
          else localStorage.removeItem('qvm');
          if (qvzVal !== null) localStorage.setItem('qvz', qvzVal);
          else localStorage.removeItem('qvz');
        } catch (e) {}

        document.addEventListener('click', function(ev) {
          var t = ev.target;
          if (t && (t.id === 'dl' || t.id === 'bd' || t.id === 'go2')) {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'rec-start' }));
            }
          } else if (t && t.id === 'rx') {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'rec-cancel' }));
            }
          }
        }, true);
      })();
      true;
    `;
  }, [project?.id]);

  const cleanupTransfer = (id: string) => {
    const tr = transfersRef.current.get(id);
    if (!tr) return;
    transfersRef.current.delete(id);
    try {
      tr.handle.close();
    } catch {
      // ignore
    }
    try {
      if (tr.tempFile.exists) tr.tempFile.delete();
    } catch {
      // ignore
    }
  };

  const notifyWebViewDone = (id: string, ok: boolean, message: string) => {
    webViewRef.current?.injectJavaScript(
      `window.__rnFileDone && window.__rnFileDone(${JSON.stringify(id)}, ${ok ? 'true' : 'false'}, ${JSON.stringify(message)}); true;`
    );
  };

  const handleMessage = async (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'open-api-credentials') {
        router.push('/settings/credentials');
        return;
      }

      if (msg.type === 'semi-check-quota') {
        (async () => {
          try {
            await serverClient.consumeSemiQuota();
            webViewRef.current?.injectJavaScript(
              `window.__rnQuotaResult && window.__rnQuotaResult(true, ''); true;`
            );
          } catch (err: any) {
            const errMsg = err?.message || 'Daily limit reached. Please upgrade your plan.';
            Alert.alert('Plan Limit', errMsg, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'View Plans', onPress: () => router.push('/buy-plans') },
            ]);
            webViewRef.current?.injectJavaScript(
              `window.__rnQuotaResult && window.__rnQuotaResult(false, ${JSON.stringify(errMsg)}); true;`
            );
          }
        })();
        return;
      }

      if (msg.type === 'semi-generate-quiz') {
        (async () => {
          try {
            const res = await serverClient.generateQuiz({
              topic: String(msg.topic || 'General Knowledge'),
              difficulty: (msg.difficulty || 'medium') as QuizDifficulty,
              language: (msg.language || 'hi') as QuizLanguageCode,
              count: Number(msg.count || 10),
              allowSmallCount: true,
              geminiApiKey: undefined,
            });
            const letters = ['A', 'B', 'C', 'D'];
            const formatted = res.questions
              .map((q, idx) => {
                const opts = q.options.slice(0, 4);
                const ansLetter = letters[q.answerIndex] || 'A';
                return `${idx + 1}. ${q.question}\nA) ${opts[0] || ''}\nB) ${opts[1] || ''}\nC) ${opts[2] || ''}\nD) ${opts[3] || ''}\nउत्तर: ${ansLetter}`;
              })
              .join('\n\n');
            webViewRef.current?.injectJavaScript(
              `window.__rnQuizResult && window.__rnQuizResult(true, ${JSON.stringify(formatted)}); true;`
            );
          } catch (err: any) {
            const errMsg = err?.message || 'Quiz generation failed';
            webViewRef.current?.injectJavaScript(
              `window.__rnQuizResult && window.__rnQuizResult(false, ${JSON.stringify(errMsg)}); true;`
            );
          }
        })();
        return;
      }

      if (msg.type === 'semi-generate-tts') {
        (async () => {
          try {
            const engine = String(msg.engine || 'edge') as 'edge' | 'google' | 'gemini' | 'elevenlabs';
            const session = await serverClient.getAuthSession();
            const isAdmin = session?.user?.role === 'admin';
            let apiKey: string | undefined;

            if (engine === 'gemini') {
              apiKey = undefined;
            } else if (engine === 'elevenlabs') {
              apiKey = undefined;
            }

            const res = await serverClient.generateTts({
              engine,
              voice: msg.voice ? String(msg.voice) : undefined,
              language: (msg.language || 'hi') as 'hi' | 'en' | 'hi-en',
              segments: Array.isArray(msg.segments) ? msg.segments : undefined,
              apiKey,
            });

            webViewRef.current?.injectJavaScript(
              `window.__rnTtsResult && window.__rnTtsResult(true, ${JSON.stringify(res.audioBase64)}, ${JSON.stringify(res.filename)}); true;`
            );
          } catch (err: any) {
            const errMsg = err?.message || 'TTS generation failed';
            if (errMsg.toLowerCase().includes('api key missing')) {
              Alert.alert('API Key Required', errMsg, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open Settings', onPress: () => router.push('/settings/credentials') },
              ]);
            }
            webViewRef.current?.injectJavaScript(
              `window.__rnTtsResult && window.__rnTtsResult(false, ${JSON.stringify(errMsg)}); true;`
            );
          }
        })();
        return;
      }

      if (msg.type === 'exit') {
        router.back();
        return;
      }

      if (msg.type === 'rec-start') {
        isRecordingRef.current = true;
        setRecBanner(true);
        return;
      }

      if (msg.type === 'rec-cancel') {
        isRecordingRef.current = false;
        setRecBanner(false);
        return;
      }

      if (msg.type === 'rec-info') {
        isRecordingRef.current = false;
        setRecBanner(false);
        console.log('[SemiRecInfo]', {
          mime: msg.mime,
          ext: msg.ext,
          sizeBytes: msg.sizeBytes,
          durationMs: msg.durationMs,
        });

        const current = projectRef.current;
        if (current) {
          let prevMeta: Record<string, any> = {};
          try {
            prevMeta = current.metadataJson ? JSON.parse(current.metadataJson) : {};
          } catch {
            prevMeta = {};
          }
          const updated: VideoProject = {
            ...current,
            actualDurationSec: msg.durationMs ? Math.round(Number(msg.durationMs) / 1000) : current.actualDurationSec,
            metadataJson: JSON.stringify({
              ...prevMeta,
              recInfo: {
                mime: msg.mime,
                ext: msg.ext,
                sizeBytes: msg.sizeBytes,
                durationMs: msg.durationMs,
              },
            }),
            updatedAtEpochMs: Date.now(),
          };
          projectRef.current = updated;
          projectRepository.update(updated);
          updateProjectInStore(updated);
        }
        return;
      }

      if (msg.type === 'file-start') {
        const id = String(msg.id || '');
        const name = String(msg.name || 'output.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
        const mime = String(msg.mime || 'application/octet-stream');
        const size = Number(msg.size || 0);
        try {
          const tempFile = new File(Paths.cache, `semi_tmp_${id}_${name}`);
          tempFile.create({ overwrite: true });
          const handle = tempFile.open();
          transfersRef.current.set(id, {
            id,
            name,
            mime,
            size,
            tempFile,
            handle,
            receivedBytes: 0,
          });
        } catch (err: any) {
          notifyWebViewDone(id, false, `Failed to start save: ${err?.message || 'error'}`);
        }
        return;
      }

      if (msg.type === 'file-chunk') {
        const id = String(msg.id || '');
        const index = Number(msg.index || 0);
        const tr = transfersRef.current.get(id);
        if (!tr) {
          notifyWebViewDone(id, false, 'Transfer session missing');
          return;
        }
        try {
          const bytes = base64ToUint8Array(String(msg.data || ''));
          await tr.handle.writeBytes(bytes);
          tr.receivedBytes += bytes.byteLength;
          webViewRef.current?.injectJavaScript(
            `window.__rnAck && window.__rnAck(${JSON.stringify(id)}, ${index}); true;`
          );
        } catch (err: any) {
          cleanupTransfer(id);
          notifyWebViewDone(id, false, `Chunk write failed: ${err?.message || 'error'}`);
        }
        return;
      }

      if (msg.type === 'file-end') {
        const id = String(msg.id || '');
        const tr = transfersRef.current.get(id);
        if (!tr) {
          notifyWebViewDone(id, false, 'Transfer session missing');
          return;
        }
        transfersRef.current.delete(id);

        try {
          tr.handle.close();
          const current = projectRef.current;
          const projId = current?.id || 'default';
          const destDir = new Directory(Paths.document, 'semi', projId);
          destDir.create({ intermediates: true, idempotent: true });

          const destFile = new File(destDir, tr.name);
          if (destFile.exists) destFile.delete();
          tr.tempFile.move(destFile);

          const isPdf = tr.name.toLowerCase().endsWith('.pdf') || tr.mime.includes('pdf');
          if (isPdf) {
            notifyWebViewDone(id, true, `PDF सेव हो गया ✓ (${tr.name})`);
            if (await Sharing.isAvailableAsync()) {
              await Sharing.shareAsync(destFile.uri, { mimeType: 'application/pdf' });
            }
          } else {
            if (current) {
              const updated: VideoProject = {
                ...current,
                outputMp4Path: destFile.uri,
                status: 'approved',
                updatedAtEpochMs: Date.now(),
              };
              projectRef.current = updated;
              projectRepository.update(updated);
              updateProjectInStore(updated);
            }
            notifyWebViewDone(id, true, `वीडियो सेव हो गया ✓ (${tr.name})`);
            router.push({ pathname: '/semi/preview/[projectId]', params: { projectId: projId } });
          }
        } catch (err: any) {
          try {
            if (tr.tempFile.exists) tr.tempFile.delete();
          } catch {
            // ignore
          }
          notifyWebViewDone(id, false, `Save failed: ${err?.message || 'error'}`);
        }
        return;
      }

      if (msg.type === 'state') {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          const current = projectRef.current;
          if (!current) return;

          let parsedQvm: Record<string, any> | undefined = current.semiState?.qvm;
          let parsedQvz: Record<string, any> | undefined = current.semiState?.qvz;

          try {
            if (typeof msg.qvm === 'string' && msg.qvm) parsedQvm = JSON.parse(msg.qvm);
          } catch {
            // keep previous
          }
          try {
            if (typeof msg.qvz === 'string' && msg.qvz) parsedQvz = JSON.parse(msg.qvz);
          } catch {
            // keep previous
          }

          const nextSemiState: SemiProjectState = {
            qvm: parsedQvm,
            qvz: parsedQvz,
          };

          const updatedTitle =
            typeof parsedQvm?.h1 === 'string' && parsedQvm.h1.trim()
              ? parsedQvm.h1.trim()
              : current.title;

          const updated: VideoProject = {
            ...current,
            title: updatedTitle,
            workflow: 'semi',
            semiState: nextSemiState,
            updatedAtEpochMs: Date.now(),
          };

          projectRef.current = updated;
          projectRepository.update(updated);
          updateProjectInStore(updated);
        }, 500);
      }
    } catch {
      // Ignore malformed messages
    }
  };

  if (loadError) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <Ionicons name="alert-circle" size={48} color={colors.error} />
        <Text style={[styles.errorText, { color: colors.text }]}>{loadError}</Text>
        <TouchableOpacity style={[styles.backBtn, { backgroundColor: colors.primary }]} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!html || !project) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading Semi Automation Studio...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      {isFocused && <KeepAwakeGuard />}
      {recBanner && (
        <View style={styles.recBanner}>
          <Ionicons name="sunny" size={16} color="#111827" />
          <Text style={styles.recBannerText}>
            Recording is real time — keep the app open and screen on until it finishes.
          </Text>
        </View>
      )}
      <NativeWebView
        ref={webViewRef}
        source={{ html, baseUrl: 'https://localhost' }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        setSupportMultipleWindows={false}
        originWhitelist={['https://localhost']}
        overScrollMode="never"
        injectedJavaScriptBeforeContentLoaded={beforeContentLoadedScript}
        onMessage={handleMessage}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  webview: { flex: 1 },
  recBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  recBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  loadingText: { fontSize: 14, fontWeight: '600' },
  errorText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  backBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10, marginTop: 6 },
  backBtnText: { color: '#FFF', fontWeight: '700' },
});
