import { NativeModules, NativeEventEmitter, Platform } from 'react-native';

// Unity Ads native module is auto-registered by the SDK when included via Gradle
const { UnityAds: NativeUnityAds } = NativeModules;

const GAME_ID = '800543750';
const AD_UNIT = 'Rewarded_Android';

let initialized = false;
let emitter: NativeEventEmitter | null = null;

function getEmitter(): NativeEventEmitter {
  if (!emitter && NativeUnityAds) {
    emitter = new NativeEventEmitter(NativeUnityAds);
  }
  return emitter!;
}

export function isUnityAdsAvailable(): boolean {
  return Platform.OS === 'android' && !!NativeUnityAds;
}

export function initializeUnityAds(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isUnityAdsAvailable()) return reject(new Error('UNSUPPORTED'));
    if (initialized) return resolve();

    const sub = getEmitter().addListener('UnityAdsInitializationComplete', () => {
      sub.remove();
      initialized = true;
      resolve();
    });
    const subErr = getEmitter().addListener('UnityAdsInitializationFailed', (e: any) => {
      subErr.remove();
      reject(new Error(e?.message || 'Unity Ads init failed'));
    });

    NativeUnityAds.initialize(GAME_ID, false);
  });
}

export function loadRewardedAd(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isUnityAdsAvailable()) return reject(new Error('UNSUPPORTED'));

    const sub = getEmitter().addListener('UnityAdsLoadComplete', (e: any) => {
      if (e?.placementId === AD_UNIT) { sub.remove(); subErr.remove(); resolve(); }
    });
    const subErr = getEmitter().addListener('UnityAdsLoadFailed', (e: any) => {
      if (e?.placementId === AD_UNIT) { sub.remove(); subErr.remove(); reject(new Error(e?.message || 'Load failed')); }
    });

    NativeUnityAds.load(AD_UNIT);
  });
}

export function showRewardedAd(): Promise<'rewarded' | 'skipped'> {
  return new Promise((resolve, reject) => {
    if (!isUnityAdsAvailable()) return reject(new Error('UNSUPPORTED'));

    const subComplete = getEmitter().addListener('UnityAdsShowComplete', (e: any) => {
      if (e?.placementId !== AD_UNIT) return;
      cleanup();
      // COMPLETED = user watched fully, SKIPPED = user skipped
      resolve(e?.state === 'COMPLETED' ? 'rewarded' : 'skipped');
    });
    const subFail = getEmitter().addListener('UnityAdsShowFailed', (e: any) => {
      if (e?.placementId !== AD_UNIT) return;
      cleanup();
      reject(new Error(e?.message || 'Show failed'));
    });

    function cleanup() { subComplete.remove(); subFail.remove(); }

    NativeUnityAds.show(AD_UNIT);
  });
}
