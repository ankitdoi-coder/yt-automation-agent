import axios, { AxiosInstance } from 'axios';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { PublishRequest, PublishReceipt, SocialPlatform, OAuthConnectionStatus } from '@/types';

/**
 * MetaPublisher - Publishes videos to Facebook Reels and Instagram Reels/Feed
 * using Meta Graph API v20.0
 */

const META_CONFIG = {
  graphUrl: 'https://graph.facebook.com/v20.0',
  authUrl: 'https://www.facebook.com/v20.0/dialog/oauth',
  tokenUrl: 'https://graph.facebook.com/v20.0/oauth/access_token',
  scopes: [
    'pages_show_list',
    'pages_read_engagement',
    'pages_manage_posts',
    'pages_manage_engagement',
    'instagram_basic',
    'instagram_content_publish',
    'instagram_manage_comments',
    'instagram_manage_insights',
  ],
  redirectUri: 'com.examiq.studio://oauth2callback',
};

interface MetaTokens {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface FacebookPage {
  id: string;
  name: string;
  access_token: string;
  category: string;
}

interface InstagramAccount {
  id: string;
  username: string;
  account_type: string;
}

export class MetaPublisher {
  private client: AxiosInstance;
  private appId: string = '';
  private appSecret: string = '';
  private pageId: string = '';
  private pageAccessToken: string = '';
  private igBusinessAccountId: string = '';
  private igUserAccessToken: string = '';

  constructor() {
    this.client = axios.create({
      baseURL: META_CONFIG.graphUrl,
      timeout: 300000,
    });
    this.loadCredentials();
  }

  private async loadCredentials(): Promise<void> {
    try {
      this.appId = await SecureStore.getItemAsync('meta_fb_app_id') || '';
      this.appSecret = await SecureStore.getItemAsync('meta_fb_app_secret') || '';
      this.pageId = await SecureStore.getItemAsync('meta_fb_page_id') || '';
      this.pageAccessToken = await SecureStore.getItemAsync('meta_fb_page_access_token') || '';
      this.igBusinessAccountId = await SecureStore.getItemAsync('meta_ig_business_account_id') || '';
      this.igUserAccessToken = await SecureStore.getItemAsync('meta_ig_user_access_token') || '';
    } catch (e) {
      console.warn('Failed to load Meta credentials:', e);
    }
  }

  async setFacebookCredentials(appId: string, appSecret: string): Promise<void> {
    this.appId = appId;
    this.appSecret = appSecret;
    await SecureStore.setItemAsync('meta_fb_app_id', appId);
    await SecureStore.setItemAsync('meta_fb_app_secret', appSecret);
  }

  async setPageCredentials(pageId: string, pageAccessToken: string): Promise<void> {
    this.pageId = pageId;
    this.pageAccessToken = pageAccessToken;
    await SecureStore.setItemAsync('meta_fb_page_id', pageId);
    await SecureStore.setItemAsync('meta_fb_page_access_token', pageAccessToken);
  }

  async setInstagramCredentials(igBusinessAccountId: string, igUserAccessToken: string): Promise<void> {
    this.igBusinessAccountId = igBusinessAccountId;
    this.igUserAccessToken = igUserAccessToken;
    await SecureStore.setItemAsync('meta_ig_business_account_id', igBusinessAccountId);
    await SecureStore.setItemAsync('meta_ig_user_access_token', igUserAccessToken);
  }

  /**
   * Get authorization URL for Facebook OAuth
   */
  async getFacebookAuthUrl(): Promise<string> {
    const state = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await SecureStore.setItemAsync('meta_fb_oauth_state', state);

    const params = new URLSearchParams({
      client_id: this.appId,
      redirect_uri: META_CONFIG.redirectUri,
      response_type: 'code',
      scope: META_CONFIG.scopes.join(','),
      state,
      auth_type: 'rerequest',
    });

    return `${META_CONFIG.authUrl}?${params.toString()}`;
  }

  /**
   * Handle Facebook OAuth callback
   */
  async handleFacebookCallback(authCode: string, state: string): Promise<boolean> {
    try {
      const storedState = await SecureStore.getItemAsync('meta_fb_oauth_state');
      if (storedState !== state) throw new Error('Invalid OAuth state');

      // Exchange code for user access token
      const userTokenResponse = await axios.get(META_CONFIG.tokenUrl, {
        params: {
          client_id: this.appId,
          client_secret: this.appSecret,
          redirect_uri: META_CONFIG.redirectUri,
          code: authCode,
        },
      });

      const userAccessToken = userTokenResponse.data.access_token;

      // Get long-lived user token
      const longLivedResponse = await axios.get(META_CONFIG.tokenUrl, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: this.appId,
          client_secret: this.appSecret,
          fb_exchange_token: userAccessToken,
        },
      });

      const longLivedToken = longLivedResponse.data.access_token;

      // Get user's pages
      const pagesResponse = await axios.get(`${META_CONFIG.graphUrl}/me/accounts`, {
        params: { access_token: longLivedToken },
      });

      const pages: FacebookPage[] = pagesResponse.data.data;
      if (pages.length === 0) throw new Error('No pages found');

      // For now, use first page (in production, let user choose)
      const page = pages[0];
      this.pageId = page.id;
      this.pageAccessToken = page.access_token;

      await SecureStore.setItemAsync('meta_fb_page_id', page.id);
      await SecureStore.setItemAsync('meta_fb_page_access_token', page.access_token);

      // Get Instagram business account linked to page
      const igResponse = await axios.get(`${META_CONFIG.graphUrl}/${page.id}`, {
        params: { fields: 'instagram_business_account', access_token: page.access_token },
      });

      if (igResponse.data.instagram_business_account) {
        this.igBusinessAccountId = igResponse.data.instagram_business_account.id;
        // Get Instagram user token
        const igTokenResponse = await axios.get(`${META_CONFIG.graphUrl}/${this.igBusinessAccountId}`, {
          params: { fields: 'access_token', access_token: page.access_token },
        });
        if (igTokenResponse.data.access_token) {
          this.igUserAccessToken = igTokenResponse.data.access_token;
          await SecureStore.setItemAsync('meta_ig_business_account_id', this.igBusinessAccountId);
          await SecureStore.setItemAsync('meta_ig_user_access_token', this.igUserAccessToken);
        }
      }

      return true;
    } catch (error: any) {
      console.error('Facebook auth callback failed:', error);
      return false;
    }
  }

  isFacebookConfigured(): boolean {
    return !!this.pageId && !!this.pageAccessToken;
  }

  isInstagramConfigured(): boolean {
    return !!this.igBusinessAccountId && !!this.igUserAccessToken;
  }

  /**
   * Publish video to Facebook Reels
   */
  async publishToFacebookReels(request: PublishRequest): Promise<PublishReceipt> {
    if (!this.isFacebookConfigured()) {
      throw new Error('Facebook not configured. Missing page ID or access token.');
    }

    // Step 1: Upload video to get video ID
    const videoId = await this.uploadVideoToFacebook(request.mp4FileUri);

    // Step 2: Publish as Reel
    const reelId = await this.publishFacebookReel(videoId, request);

    // Step 3: Upload thumbnail if provided
    if (request.thumbnailFileUri) {
      await this.uploadThumbnailToFacebook(reelId, request.thumbnailFileUri);
    }

    // Step 4: Post engagement comment
    let commentId: string | undefined = undefined;
    if (request.postEngagementComment) {
      commentId = (await this.postCommentToFacebook(reelId, this.generateEngagementComment(request))) ?? undefined;
    }

    return {
      platform: 'facebook' as SocialPlatform,
      remoteId: reelId,
      remoteUrl: `https://facebook.com/reel/${reelId}`,
      privacyObserved: request.privacyStatus.toLowerCase(),
      commentPostedId: commentId,
      publishedAtEpochMs: Date.now(),
    };
  }

  /**
   * Publish video to Instagram Reels
   */
  async publishToInstagramReels(request: PublishRequest): Promise<PublishReceipt> {
    if (!this.isInstagramConfigured()) {
      throw new Error('Instagram not configured. Missing business account ID or access token.');
    }

    // Step 1: Create media container
    const containerId = await this.createInstagramMediaContainer(request.mp4FileUri, request, true);

    // Step 2: Publish media container
    const mediaId = await this.publishInstagramMedia(containerId);

    // Step 3: Post engagement comment
    let commentId: string | undefined = undefined;
    if (request.postEngagementComment) {
      commentId = (await this.postCommentToInstagram(mediaId, this.generateEngagementComment(request))) ?? undefined;
    }

    return {
      platform: 'instagram' as SocialPlatform,
      remoteId: mediaId,
      remoteUrl: `https://instagram.com/reel/${mediaId}`,
      privacyObserved: request.privacyStatus.toLowerCase(),
      commentPostedId: commentId,
      publishedAtEpochMs: Date.now(),
    };
  }

  /**
   * Publish to Instagram Feed (carousel or single image)
   */
  async publishToInstagramFeed(request: PublishRequest): Promise<PublishReceipt> {
    if (!this.isInstagramConfigured()) {
      throw new Error('Instagram not configured.');
    }

    if (request.carouselImages && request.carouselImages.length > 0) {
      // Carousel post
      const containerIds = await Promise.all(
        request.carouselImages.map(img => this.createInstagramMediaContainer(img, request, false))
      );
      const carouselContainerId = await this.createInstagramCarousel(containerIds, request);
      const mediaId = await this.publishInstagramMedia(carouselContainerId);

      let commentId: string | undefined = undefined;
      if (request.postEngagementComment) {
        commentId = (await this.postCommentToInstagram(mediaId, this.generateEngagementComment(request))) ?? undefined;
      }

      return {
        platform: 'instagram' as SocialPlatform,
        remoteId: mediaId,
        remoteUrl: `https://instagram.com/p/${mediaId}`,
        privacyObserved: request.privacyStatus.toLowerCase(),
        commentPostedId: commentId,
        publishedAtEpochMs: Date.now(),
      };
    } else {
      // Single image/video post
      const containerId = await this.createInstagramMediaContainer(request.mp4FileUri, request, false);
      const mediaId = await this.publishInstagramMedia(containerId);

      let commentId: string | undefined = undefined;
      if (request.postEngagementComment) {
        commentId = (await this.postCommentToInstagram(mediaId, this.generateEngagementComment(request))) ?? undefined;
      }

      return {
        platform: 'instagram' as SocialPlatform,
        remoteId: mediaId,
        remoteUrl: `https://instagram.com/p/${mediaId}`,
        privacyObserved: request.privacyStatus.toLowerCase(),
        commentPostedId: commentId,
        publishedAtEpochMs: Date.now(),
      };
    }
  }

  // ==================== Facebook Methods ====================

  private async uploadVideoToFacebook(videoFile: string): Promise<string> {
    const url = `${META_CONFIG.graphUrl}/${this.pageId}/video_reels`;

    const formData = new FormData();
    formData.append('access_token', this.pageAccessToken!);
    formData.append('upload_phase', 'start');
    formData.append('video_file', {
      uri: videoFile,
      type: 'video/mp4',
      name: 'video.mp4',
    } as any);

    const response = await axios.post(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });

    return response.data.video_id;
  }

  private async publishFacebookReel(videoId: string, request: PublishRequest): Promise<string> {
    const url = `${META_CONFIG.graphUrl}/${this.pageId}/video_reels`;

    const response = await axios.post(url, {
      video_id: videoId,
      description: request.descriptionOrCaption,
      title: request.title,
    }, {
      headers: {
        'Authorization': `Bearer ${this.pageAccessToken}`,
        'Content-Type': 'application/json',
      },
    });

    return response.data.id;
  }

  private async uploadThumbnailToFacebook(reelId: string, thumbnailFile: string): Promise<void> {
    const url = `${META_CONFIG.graphUrl}/${reelId}/picture`;

    const formData = new FormData();
    formData.append('access_token', this.pageAccessToken!);
    formData.append('picture', {
      uri: thumbnailFile,
      type: 'image/jpeg',
      name: 'thumbnail.jpg',
    } as any);

    await axios.post(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  private async postCommentToFacebook(reelId: string, comment: string): Promise<string | null> {
    const url = `${META_CONFIG.graphUrl}/${reelId}/comments`;

    try {
      const response = await axios.post(url, {
        message: comment,
      }, {
        headers: { 'Authorization': `Bearer ${this.pageAccessToken}` },
      });
      return response.data.id;
    } catch {
      return null;
    }
  }

  // ==================== Instagram Methods ====================

  private async createInstagramMediaContainer(
    mediaFile: string,
    request: PublishRequest,
    isReel: boolean
  ): Promise<string> {
    const url = `${META_CONFIG.graphUrl}/${this.igBusinessAccountId}/media`;

    const isVideo = mediaFile.endsWith('.mp4');
    const mediaType = isReel && isVideo ? 'REELS' : isVideo ? 'VIDEO' : 'IMAGE';

    const caption = `${request.descriptionOrCaption}\n\n${request.tags.join(' ')}`;

    const response = await axios.post(url, {
      media_type: mediaType,
      caption: caption,
      media_url: mediaFile, // In production, upload to a public URL first
      access_token: this.igUserAccessToken,
    });

    return response.data.id;
  }

  private async createInstagramCarousel(containerIds: string[], request: PublishRequest): Promise<string> {
    const url = `${META_CONFIG.graphUrl}/${this.igBusinessAccountId}/media`;

    const caption = `${request.descriptionOrCaption}\n\n${request.tags.join(' ')}`;

    const response = await axios.post(url, {
      media_type: 'CAROUSEL',
      children: containerIds,
      caption: caption,
      access_token: this.igUserAccessToken,
    });

    return response.data.id;
  }

  private async publishInstagramMedia(containerId: string): Promise<string> {
    const url = `${META_CONFIG.graphUrl}/${this.igBusinessAccountId}/media_publish`;

    const response = await axios.post(url, {
      creation_id: containerId,
      access_token: this.igUserAccessToken,
    });

    return response.data.id;
  }

  private async postCommentToInstagram(mediaId: string, comment: string): Promise<string | null> {
    const url = `${META_CONFIG.graphUrl}/${mediaId}/comments`;

    try {
      const response = await axios.post(url, {
        message: comment,
        access_token: this.igUserAccessToken,
      });
      return response.data.id;
    } catch {
      return null;
    }
  }

  private generateEngagementComment(request: PublishRequest): string {
    const comments = [
      'आपका क्या जवाब है? कमेंट में बताएं! 👇',
      'कितने सही हुए? स्कोर शेयर करें! 📝',
      'अगला टॉपिक क्या होना चाहिए? सुझाव दें! 💡',
      'ये जानकारी कैसी लगी? लाइक करें! ❤️',
    ];
    return comments[Date.now() % comments.length];
  }

  /**
   * Validate access tokens
   */
  async validateTokens(): Promise<{ facebookValid: boolean; instagramValid: boolean }> {
    let facebookValid = false;
    let instagramValid = false;

    if (this.isFacebookConfigured()) {
      try {
        await axios.get(`${META_CONFIG.graphUrl}/me`, {
          params: { fields: 'id,name', access_token: this.pageAccessToken },
        });
        facebookValid = true;
      } catch {}
    }

    if (this.isInstagramConfigured()) {
      try {
        await axios.get(`${META_CONFIG.graphUrl}/me`, {
          params: { fields: 'id,username', access_token: this.igUserAccessToken },
        });
        instagramValid = true;
      } catch {}
    }

    return { facebookValid, instagramValid };
  }

  /**
   * Get connection status
   */
  async getConnectionStatus(): Promise<OAuthConnectionStatus[]> {
    const fbValid = this.isFacebookConfigured();
    const igValid = this.isInstagramConfigured();

    const statuses: OAuthConnectionStatus[] = [];

    if (fbValid) {
      try {
        const response = await axios.get(`${META_CONFIG.graphUrl}/${this.pageId}`, {
          params: { fields: 'name', access_token: this.pageAccessToken },
        });
        statuses.push({
          platform: 'facebook',
          connected: true,
          accountDisplayName: response.data.name,
          grantedScopes: META_CONFIG.scopes,
        });
      } catch {
        statuses.push({ platform: 'facebook', connected: false, grantedScopes: [] });
      }
    } else {
      statuses.push({ platform: 'facebook', connected: false, grantedScopes: [] });
    }

    if (igValid) {
      try {
        const response = await axios.get(`${META_CONFIG.graphUrl}/${this.igBusinessAccountId}`, {
          params: { fields: 'username', access_token: this.igUserAccessToken },
        });
        statuses.push({
          platform: 'instagram',
          connected: true,
          accountDisplayName: response.data.username,
          grantedScopes: META_CONFIG.scopes,
        });
      } catch {
        statuses.push({ platform: 'instagram', connected: false, grantedScopes: [] });
      }
    } else {
      statuses.push({ platform: 'instagram', connected: false, grantedScopes: [] });
    }

    return statuses;
  }
}

// Singleton instance
export const metaPublisher = new MetaPublisher();