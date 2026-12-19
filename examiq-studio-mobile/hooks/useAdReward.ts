import { useRef, useState, useCallback } from 'react';
import { serverClient } from '@/services/api/serverClient';
import { isUnityAdsAvailable, initializeUnityAds, loadRewardedAd, showRewardedAd } from '@/services/unityAds';

export interface AdRewardState {
  isLoading: boolean;
  isLoaded: boolean;
  isClaiming: boolean;
  error: string | null;
  sessionNonce: string | null;
  lastAdTime: number;
  cooldownMs: number;
}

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
      const session = await serverClient.startAdRewardSession('unity-rewarded');
      if (!session.nonce) throw new Error('No nonce received from server');
      setState(prev => ({ ...prev, sessionNonce: session.nonce }));
      return session.nonce;
    } catch (err: any) {
      setState(prev => ({ ...prev, error: err?.message || 'Failed to start session', isLoading: false }));
      throw err;
    }
  }, []);

  const loadAd = useCallback(async () => {
    try {
      if (!isUnityAdsAvailable()) throw new Error('UNSUPPORTED');

      setState(prev => ({ ...prev, isLoading: true, error: null }));
      await initializeUnityAds();
      await loadRewardedAd();
      setState(prev => ({ ...prev, isLoaded: true, isLoading: false }));
    } catch (err: any) {
      const isUnsupported = err?.message === 'UNSUPPORTED';
      setState(prev => ({
        ...prev,
        error: err?.message || 'Failed to load ad',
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

  const showAd = useCallback(async (_nonce: string, onReward: () => Promise<void>) => {
    try {
      setState(prev => ({ ...prev, isClaiming: true, error: null }));
      const result = await showRewardedAd();

      if (result === 'rewarded') {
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
      } else {
        // skipped - no reward
        setState(prev => ({ ...prev, isClaiming: false, isLoaded: false }));
      }
    } catch (err: any) {
      setState(prev => ({
        ...prev,
        isClaiming: false,
        isLoaded: false,
        error: err?.message || 'Failed to show ad',
        cooldownMs: AD_FAILURE_COOLDOWN_MS,
      }));
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = setTimeout(() => {
        setState(prev => ({ ...prev, cooldownMs: 0 }));
      }, AD_FAILURE_COOLDOWN_MS);
      throw err;
    }
  }, []);

  const reset = useCallback(() => {
    if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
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
