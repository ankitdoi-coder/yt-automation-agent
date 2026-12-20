import axios, { AxiosInstance } from 'axios';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { PublishRequest, PublishReceipt, SocialPlatform, OAuthLaunchSpec, OAuthConnectionStatus } from '@/types';

/**
 * YouTubePublisher - Publishes videos to YouTube using YouTube Data API v3
 * Uses OAuth2 authentication with PKCE
 */

const YOUTUBE_CONFIG = {
  authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  apiBaseUrl: 'https://www.googleapis.com/youtube/v3',
  scopes: [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube',
    'https://www.googleapis.com/auth/youtube.readonly',
    'https://www.googleapis.com/auth/yt-analytics.readonly',
  ],
  redirectUri: 'com.examiq.studio://oauth2callback',
};

interface YouTubeTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export class YouTubePublisher {
  private client: AxiosInstance;
  private clientId: string = '';
  private clientSecret: string = '';
  private tokens: YouTubeTokens | null = null;
  private tokenExpiry: number = 0;

  constructor() {
    this.client = axios.create({
      baseURL: YOUTUBE_CONFIG.apiBaseUrl,
      timeout: 300000, // 5 min for uploads
    });
    this.loadCredentials();
  }

  private async loadCredentials(): Promise<void> {
    try {
      this.clientId = await SecureStore.getItemAsync('youtube_oauth_client_id') || '';
      this.clientSecret = await SecureStore.getItemAsync('youtube_oauth_client_secret') || '';
      
      const tokensJson = await SecureStore.getItemAsync('youtube_oauth_tokens');
      if (tokensJson) {
        const parsed: YouTubeTokens = JSON.parse(tokensJson);
        this.tokens = parsed;
        this.tokenExpiry = Date.now() + (parsed.expires_in * 1000);
        this.client.defaults.headers.common['Authorization'] = `Bearer ${parsed.access_token}`;
      }
    } catch (e) {
      console.warn('Failed to load YouTube credentials:', e);
    }
  }

  async setCredentials(clientId: string, clientSecret: string): Promise<void> {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    await SecureStore.setItemAsync('youtube_oauth_client_id', clientId);
    await SecureStore.setItemAsync('youtube_oauth_client_secret', clientSecret);
  }

  async setTokens(tokens: YouTubeTokens): Promise<void> {
    this.tokens = tokens;
    this.tokenExpiry = Date.now() + (tokens.expires_in * 1000);
    this.client.defaults.headers.common['Authorization'] = `Bearer ${tokens.access_token}`;
    await SecureStore.setItemAsync('youtube_oauth_tokens', JSON.stringify(tokens));
  }

  /**
   * Get authorization URL for OAuth2 flow
   */
  async getAuthorizationUrl(): Promise<string> {
    const state = `yt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const codeVerifier = this.generateCodeVerifier();
    const codeChallenge = await this.generateCodeChallenge(codeVerifier);

    // Store code verifier for later
    SecureStore.setItemAsync('youtube_code_verifier', codeVerifier);
    SecureStore.setItemAsync('youtube_oauth_state', state);

    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: YOUTUBE_CONFIG.redirectUri,
      response_type: 'code',
      scope: YOUTUBE_CONFIG.scopes.join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'offline',
      prompt: 'consent',
    });

    return `${YOUTUBE_CONFIG.authUrl}?${params.toString()}`;
  }

  /**
   * Handle OAuth2 callback with authorization code
   */
  async handleAuthCallback(authCode: string, state: string): Promise<boolean> {
    try {
      // Verify state
      const storedState = await SecureStore.getItemAsync('youtube_oauth_state');
      if (storedState !== state) {
        throw new Error('Invalid OAuth state');
      }

      const codeVerifier = await SecureStore.getItemAsync('youtube_code_verifier');
      if (!codeVerifier) {
        throw new Error('Code verifier not found');
      }

      // Exchange code for tokens
      const response = await axios.post(YOUTUBE_CONFIG.tokenUrl, new URLSearchParams({
        code: authCode,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: YOUTUBE_CONFIG.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      const tokens: YouTubeTokens = response.data;
      await this.setTokens(tokens);

      // Clean up
      await SecureStore.deleteItemAsync('youtube_code_verifier');
      await SecureStore.deleteItemAsync('youtube_oauth_state');

      return true;
    } catch (error: any) {
      console.error('YouTube auth callback failed:', error);
      return false;
    }
  }

  /**
   * Refresh access token
   */
  private async refreshToken(): Promise<boolean> {
    if (!this.tokens?.refresh_token) return false;

    try {
      const response = await axios.post(YOUTUBE_CONFIG.tokenUrl, new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: this.tokens.refresh_token,
        grant_type: 'refresh_token',
      }), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      const tokens: YouTubeTokens = {
        ...this.tokens!,
        ...response.data,
        refresh_token: this.tokens!.refresh_token, // Keep original refresh token
      };

      await this.setTokens(tokens);
      return true;
    } catch (error) {
      console.error('Token refresh failed:', error);
      return false;
    }
  }

  /**
   * Ensure valid access token
   */
  private async ensureValidToken(): Promise<void> {
    if (!this.tokens) throw new Error('Not authenticated with YouTube');
    
    if (Date.now() >= this.tokenExpiry - 60000) { // Refresh 1 min before expiry
      await this.refreshToken();
    }
  }

  isAuthenticated(): boolean {
    return !!this.tokens && !!this.tokens.access_token;
  }

  /**
   * Get OAuth launch spec for WebBrowser
   */
  async getOAuthLaunchSpec(): Promise<OAuthLaunchSpec> {
    const authUrl = await this.getAuthorizationUrl();
    return {
      platform: 'youtube' as SocialPlatform,
      authorizationUrl: authUrl,
      redirectUri: YOUTUBE_CONFIG.redirectUri,
      state: `yt_${Date.now()}`,
      scopes: YOUTUBE_CONFIG.scopes,
    };
  }

  /**
   * Get connection status
   */
  async getConnectionStatus(): Promise<OAuthConnectionStatus> {
    if (!this.isAuthenticated()) {
      return { platform: 'youtube', connected: false, grantedScopes: [] };
    }

    try {
      await this.ensureValidToken();
      const response = await this.client.get('/channels', {
        params: { part: 'snippet', mine: true },
      });
      
      const channel = response.data.items?.[0];
      return {
        platform: 'youtube',
        connected: true,
        accountDisplayName: channel?.snippet?.title,
        grantedScopes: YOUTUBE_CONFIG.scopes,
        expiresAtEpochMs: this.tokenExpiry,
      };
    } catch {
      return { platform: 'youtube', connected: false, grantedScopes: [] };
    }
  }

  /**
   * Publish video to YouTube
   */
  async publishVideo(request: PublishRequest): Promise<PublishReceipt> {
    await this.ensureValidToken();

    // Prepare video metadata
    const snippet = {
      title: request.title,
      description: request.descriptionOrCaption,
      tags: request.tags,
      categoryId: request.categoryId,
      defaultLanguage: request.languageCode,
      defaultAudioLanguage: request.languageCode,
    };

    const status: Record<string, unknown> = {
      privacyStatus: request.privacyStatus.toLowerCase(),
      selfDeclaredMadeForKids: false,
      madeForKids: false,
    };

    if (request.scheduledPublishAtIso) {
      status.publishAt = request.scheduledPublishAtIso;
      status.privacyStatus = 'private'; // Must be private when scheduled
    }

    // Create video resource
    const videoResource = { snippet, status };

    // Upload video using resumable upload
    const uploadedVideo = await this.uploadVideoResumable(videoResource, request.mp4FileUri);

    // Upload thumbnail if provided
    if (request.thumbnailFileUri) {
      await this.uploadThumbnail(uploadedVideo.id, request.thumbnailFileUri);
    }

    // Post engagement comment if requested
    let commentId: string | undefined = undefined;
    if (request.postEngagementComment) {
      commentId = (await this.postComment(uploadedVideo.id, this.generateEngagementComment(request))) ?? undefined;
    }

    return {
      platform: 'youtube' as SocialPlatform,
      remoteId: uploadedVideo.id,
      remoteUrl: `https://youtube.com/watch?v=${uploadedVideo.id}`,
      privacyObserved: request.privacyStatus.toLowerCase(),
      commentPostedId: commentId,
      publishedAtEpochMs: Date.now(),
    };
  }

  /**
   * Upload video using resumable upload protocol
   */
  private async uploadVideoResumable(videoResource: any, videoFile: string): Promise<{ id: string }> {
    // This is a simplified version - full resumable upload requires multiple requests
    // For Expo, we use the multipart upload (simpler but less efficient for large files)
    
    const formData = new FormData();
    formData.append('part', 'snippet,status');
    formData.append('video', {
      uri: videoFile,
      type: 'video/mp4',
      name: 'video.mp4',
    } as any);

    try {
      const response = await this.client.post('/videos', formData, {
        params: { part: 'snippet,status', uploadType: 'multipart' },
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 300000, // 5 minutes
        onUploadProgress: (progressEvent) => {
          const progress = progressEvent.loaded / progressEvent.total! * 100;
          console.log(`Upload progress: ${progress.toFixed(1)}%`);
        },
      });

      return { id: response.data.id };
    } catch (error: any) {
      throw new Error(`YouTube upload failed: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Upload custom thumbnail
   */
  private async uploadThumbnail(videoId: string, thumbnailFile: string): Promise<void> {
    const formData = new FormData();
    formData.append('media', {
      uri: thumbnailFile,
      type: 'image/jpeg',
      name: 'thumbnail.jpg',
    } as any);

    await this.client.post(`/thumbnails/set`, formData, {
      params: { videoId },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  /**
   * Post comment on video
   */
  private async postComment(videoId: string, commentText: string): Promise<string | null> {
    try {
      const response = await this.client.post('/commentThreads', {
        snippet: {
          videoId,
          topLevelComment: {
            snippet: { textOriginal: commentText },
          },
        },
      }, { params: { part: 'snippet' } });

      return response.data.id;
    } catch (error) {
      console.warn('Comment posting failed:', error);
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
   * Revoke stored credentials
   */
  async revokeCredentials(): Promise<void> {
    this.tokens = null;
    this.tokenExpiry = 0;
    this.client.defaults.headers.common['Authorization'] = undefined;
    await SecureStore.deleteItemAsync('youtube_oauth_tokens');
  }

  /**
   * Generate PKCE code verifier
   */
  private generateCodeVerifier(): string {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return btoa(String.fromCharCode(...array))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  /**
   * Generate PKCE code challenge
   */
  private async generateCodeChallenge(verifier: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }
}

// Singleton instance
export const youtubePublisher = new YouTubePublisher();