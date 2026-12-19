import { useRef, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import { serverClient } from '@/services/api/serverClient';

export interface AdRewardState {
  isLoading: boolean;
  isLoaded: boolean;
  isClaiming: boolean;
  error: string | null;
  sessionNonce: string | null;
  lastAdTime: number;
  cooldownMs: number;
}

// Test ad unit ID - replace with real one from AdMob dashboard after first build
const ADMOB_REWARDED_UNIT_ID = 'ca-app-pub-3940256099942544/5224354917';
const AD_COOLDOWN_MS = 30000;
const AD_FAILURE_COOLDOWN_MS = 5 * 60 * 1000;

export function useAdReward() {
  const [state, setState] = useState<AdRewardState>({
    isLoading: false,
    isLoaded: false,
    isClaiming: false,
    error: null,
    sessionNonce: null,
    lastAdTime: 0,
    cooldownMs: 0,
  });

  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startSession = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      const session = await serverClient.startAdRewardSession('admob-rewarded');
      if (!session.nonce) throw new Error('No nonce received from server');
      setState(prev => ({ ...prev, sessionNonce: session.nonce }));
      return session.nonce;
    } catch (err: any) {
      setState(prev => ({ ...prev, error: err?.message || 'Failed to start ad session', isLoading: false }));
      throw err;
    }
  }, []);

  const loadAd = useCallback(async () => {
    try {
      if (Platform.OS === 'web') throw new Error('UNSUPPORTED');

      setState(prev => ({ ...prev, isLoading: true, error: null }));

      let RewardedAd: any, RewardedAdEventType: any, AdEventType: any;
      try {
        const module = require('react-native-google-mobile-ads');
        RewardedAd = module.RewardedAd;
        RewardedAdEventType = module.RewardedAdEventType;
        AdEventType = module.AdEventType;
      } catch {
        throw new Error('UNSUPPORTED');
      }

      if (!RewardedAd || typeof RewardedAd.createForAdRequest !== 'function') {
        throw new Error('UNSUPPORTED');
      }

      const ad = RewardedAd.createForAdRequest(ADMOB_REWARDED_UNIT_ID, {
        requestNonPersonalizedAdsOnly: false,
      });

      await new Promise<void>((resolve, reject) => {
        const unsubLoaded = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          unsubLoaded();
          resolve();
        });
        const unsubError = ad.addAdEventListener(AdEventType.ERROR, (error: any) => {
          unsubError();
          reject(new Error(error?.message || 'Ad failed to load'));
        });
        ad.load();
      });

      // Store ad instance for showAd
      (loadAd as any)._adInstance = ad;
      (loadAd as any)._RewardedAdEventType = RewardedAdEventType;
      (loadAd as any)._AdEventType = AdEventType;

      setState(prev => ({ ...prev, isLoaded: true, isLoading: false }));
    } catch (err: any) {
      const isUnsupported = err?.message === 'UNSUPPORTED';
      setState(prev => ({
        ...prev,
        error: isUnsupported ? 'UNSUPPORTED' : (err?.message || 'Failed to load ad'),
        isLoading: false,
        cooldownMs: isUnsupported ? 0 : AD_FAILURE_COOLDOWN_MS,
      }));
      if (!isUnsupported) {
        if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = setTimeout(() => {
          setState(prev => ({ ...prev, cooldownMs: 0 }));
        }, AD_FAILURE_COOLDOWN_MS);
      }
      throw err;
    }
  }, []);

  const showAd = useCallback(async (nonce: string, onReward: () => Promise<void>) => {
    try {
      setState(prev => ({ ...prev, isClaiming: true, error: null }));

      const ad = (loadAd as any)._adInstance;
      const RewardedAdEventType = (loadAd as any)._RewardedAdEventType;
      const AdEventType = (loadAd as any)._AdEventType;

      if (!ad || !RewardedAdEventType) throw new Error('Ad not loaded');

      await new Promise<void>((resolve, reject) => {
        const unsubEarned = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, async () => {
          unsubEarned();
          try {
            await onReward();
            setState(prev => ({
              ...prev,
              isClaiming: false,
              isLoaded: false,
              lastAdTime: Date.now(),
              cooldownMs: AD_COOLDOWN_MS,
            }));
            if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
            cooldownTimerRef.current = setTimeout(() => {
              setState(prev => ({ ...prev, cooldownMs: 0 }));
            }, AD_COOLDOWN_MS);
            resolve();
          } catch (rewardErr: any) {
            setState(prev => ({ ...prev, isClaiming: false, error: rewardErr?.message || 'Reward claim failed' }));
            reject(rewardErr);
          }
        });

        const unsubClose = ad.addAdEventListener(AdEventType.CLOSED, () => {
          unsubClose();
          // Closed without earning reward (skipped)
          setState(prev => ({ ...prev, isClaiming: false, isLoaded: false }));
          resolve();
        });

        const unsubError = ad.addAdEventListener(AdEventType.ERROR, (error: any) => {
          unsubError();
          setState(prev => ({
            ...prev,
            isClaiming: false,
            isLoaded: false,
            error: error?.message || 'Ad failed to show',
            cooldownMs: AD_FAILURE_COOLDOWN_MS,
          }));
          if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
          cooldownTimerRef.current = setTimeout(() => {
            setState(prev => ({ ...prev, cooldownMs: 0 }));
          }, AD_FAILURE_COOLDOWN_MS);
          reject(new Error(error?.message || 'Ad failed'));
        });

        ad.show();
      });
    } catch (err: any) {
      setState(prev => ({ ...prev, isClaiming: false, error: err?.message || 'Failed to show ad' }));
      throw err;
    }
  }, []);

  const reset = useCallback(() => {
    if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
    (loadAd as any)._adInstance = null;
    setState({
      isLoading: false,
      isLoaded: false,
      isClaiming: false,
      error: null,
      sessionNonce: null,
      lastAdTime: 0,
      cooldownMs: 0,
    });
  }, []);

  return { ...state, startSession, loadAd, showAd, reset };
}
