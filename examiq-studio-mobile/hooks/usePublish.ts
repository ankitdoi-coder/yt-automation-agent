import { useState, useCallback, useEffect } from 'react';
import { publishHistoryRepository, PublishReceipt } from '@/services/storage';
import { youtubePublisher } from '@/services/api/youtube';
import { metaPublisher } from '@/services/api/meta';
import { zernioPublisher } from '@/services/api/zernio';
import { PublishRequest, SocialPlatform, PrivacyStatus } from '@/types';

/**
 * Hook for managing video publishing to multiple platforms
 */
export function usePublish() {
  const [isPublishing, setIsPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentPlatform, setCurrentPlatform] = useState<SocialPlatform | null>(null);
  const [results, setResults] = useState<PublishReceipt[]>([]);
  const [error, setError] = useState<string | null>(null);

  const publishToAll = useCallback(async (
    request: PublishRequest,
    platforms: SocialPlatform[],
    onProgress?: (platform: SocialPlatform, progress: number) => void
  ): Promise<PublishReceipt[]> => {
    setIsPublishing(true);
    setProgress(0);
    setError(null);
    setResults([]);

    const receipts: PublishReceipt[] = [];

    try {
      for (let i = 0; i < platforms.length; i++) {
        const platform = platforms[i];
        setCurrentPlatform(platform);
        onProgress?.(platform, 0);

        const platformProgress = (p: number) => {
          const overall = (i + p) / platforms.length;
          setProgress(overall);
          onProgress?.(platform, p);
        };

        platformProgress(0.1);

        let receipt: PublishReceipt;

        switch (platform) {
          case 'youtube':
            if (youtubePublisher.isAuthenticated()) {
              receipt = await youtubePublisher.publishVideo(request);
            } else {
              throw new Error('YouTube not authenticated');
            }
            break;

          case 'facebook':
            if (metaPublisher.isFacebookConfigured()) {
              receipt = await metaPublisher.publishToFacebookReels(request);
            } else if (zernioPublisher.isConfigured() && zernioPublisher.fbAccountId) {
              receipt = await zernioPublisher.publishToFacebook(request);
            } else {
              throw new Error('Facebook not configured');
            }
            break;

          case 'instagram':
            if (metaPublisher.isInstagramConfigured()) {
              if (request.isShortOrReel) {
                receipt = await metaPublisher.publishToInstagramReels(request);
              } else {
                receipt = await metaPublisher.publishToInstagramFeed(request);
              }
            } else if (zernioPublisher.isConfigured() && zernioPublisher.igAccountId) {
              receipt = await zernioPublisher.publishToInstagram(request, request.isShortOrReel);
            } else {
              throw new Error('Instagram not configured');
            }
            break;

          case 'zernio':
            // Zernio handled via Facebook/Instagram above
            throw new Error('Use Facebook/Instagram directly');

          case 'export_bundle_telegram':
            throw new Error('Telegram export not implemented');

          default:
            throw new Error(`Unknown platform: ${platform}`);
        }

        platformProgress(1.0);
        receipts.push(receipt);
        setResults([...receipts]);
      }

      // Save to history
      for (const receipt of receipts) {
        publishHistoryRepository.insert({
          ...receipt,
          projectId: request.mp4FileUri, // Would be actual projectId
          title: request.title,
          description: request.descriptionOrCaption,
          tags: request.tags,
          privacyStatus: request.privacyStatus,
          scheduledPublishAtIso: request.scheduledPublishAtIso,
          success: !!receipt.remoteId,
          warnings: [],
        });
      }

      return receipts;
    } catch (e: any) {
      setError(e.message);
      throw e;
    } finally {
      setIsPublishing(false);
      setCurrentPlatform(null);
    }
  }, []);

  const publishSingle = useCallback(async (
    request: PublishRequest,
    platform: SocialPlatform
  ): Promise<PublishReceipt> => {
    setIsPublishing(true);
    setError(null);
    setCurrentPlatform(platform);

    try {
      let receipt: PublishReceipt;

      switch (platform) {
        case 'youtube':
          if (!youtubePublisher.isAuthenticated()) throw new Error('YouTube not authenticated');
          receipt = await youtubePublisher.publishVideo(request);
          break;

        case 'facebook':
          if (metaPublisher.isFacebookConfigured()) {
            receipt = await metaPublisher.publishToFacebookReels(request);
          } else if (zernioPublisher.isConfigured()) {
            receipt = await zernioPublisher.publishToFacebook(request);
          } else {
            throw new Error('Facebook not configured');
          }
          break;

        case 'instagram':
          if (metaPublisher.isInstagramConfigured()) {
            receipt = request.isShortOrReel
              ? await metaPublisher.publishToInstagramReels(request)
              : await metaPublisher.publishToInstagramFeed(request);
          } else if (zernioPublisher.isConfigured()) {
            receipt = await zernioPublisher.publishToInstagram(request, request.isShortOrReel);
          } else {
            throw new Error('Instagram not configured');
          }
          break;

        default:
          throw new Error(`Platform not supported: ${platform}`);
      }

      return receipt;
    } catch (e: any) {
      setError(e.message);
      throw e;
    } finally {
      setIsPublishing(false);
      setCurrentPlatform(null);
    }
  }, []);

  const validatePlatforms = useCallback(async (): Promise<Record<SocialPlatform, boolean>> => {
    const results: Record<SocialPlatform, boolean> = {
      youtube: youtubePublisher.isAuthenticated(),
      facebook: metaPublisher.isFacebookConfigured() || (zernioPublisher.isConfigured() && !!zernioPublisher.fbAccountId),
      instagram: metaPublisher.isInstagramConfigured() || (zernioPublisher.isConfigured() && !!zernioPublisher.igAccountId),
      zernio: zernioPublisher.isConfigured(),
      export_bundle_telegram: false,
    };
    return results;
  }, []);

  const getAvailablePlatforms = useCallback((): SocialPlatform[] => {
    const available: SocialPlatform[] = [];
    if (youtubePublisher.isAuthenticated()) available.push('youtube');
    if (metaPublisher.isFacebookConfigured() || (zernioPublisher.isConfigured() && !!zernioPublisher.fbAccountId)) available.push('facebook');
    if (metaPublisher.isInstagramConfigured() || (zernioPublisher.isConfigured() && !!zernioPublisher.igAccountId)) available.push('instagram');
    return available;
  }, []);

  const clearResults = useCallback(() => {
    setResults([]);
    setError(null);
  }, []);

  return {
    isPublishing,
    progress,
    currentPlatform,
    results,
    error,
    publishToAll,
    publishSingle,
    validatePlatforms,
    getAvailablePlatforms,
    clearResults,
  };
}

/**
 * Hook for managing publish history
 */
export function usePublishHistory(projectId?: string) {
  const [history, setHistory] = useState<PublishReceipt[]>([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const data = publishHistoryRepository.getByProjectId(projectId);
      setHistory(data);
    } catch (e: any) {
      console.error('Failed to load publish history:', e);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return { history, loading, refresh: loadHistory };
}