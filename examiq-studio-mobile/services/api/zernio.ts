import axios, { AxiosInstance } from 'axios';
import * as FileSystem from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { PublishRequest, PublishReceipt, SocialPlatform } from '@/types';

/**
 * ZernioPublisher - Publishes videos via Zernio proxy service
 * Unified API for Facebook and Instagram publishing
 */

const ZERNIO_CONFIG = {
  baseUrl: 'https://api.zernio.com/v1',
};

interface ZernioUploadResponse {
  upload_id: string;
  error?: string;
}

interface ZernioPostResponse {
  post_id: string;
  error?: string;
}

interface ZernioCommentResponse {
  comment_id: string;
  error?: string;
}

export class ZernioPublisher {
  private client: AxiosInstance;
  private apiKey: string = '';
  public fbAccountId: string = '';
  public igAccountId: string = '';

  constructor() {
    this.client = axios.create({
      baseURL: ZERNIO_CONFIG.baseUrl,
      timeout: 300000,
    });
    this.loadCredentials();
  }

  private async loadCredentials(): Promise<void> {
    try {
      this.apiKey = await SecureStore.getItemAsync('zernio_api_key') || '';
      this.fbAccountId = await SecureStore.getItemAsync('zernio_facebook_account_id') || '';
      this.igAccountId = await SecureStore.getItemAsync('zernio_instagram_account_id') || '';
    } catch (e) {
      console.warn('Failed to load Zernio credentials:', e);
    }
  }

  async setCredentials(apiKey: string, fbAccountId?: string, igAccountId?: string): Promise<void> {
    this.apiKey = apiKey;
    if (fbAccountId) this.fbAccountId = fbAccountId;
    if (igAccountId) this.igAccountId = igAccountId;
    
    await SecureStore.setItemAsync('zernio_api_key', apiKey);
    if (fbAccountId) await SecureStore.setItemAsync('zernio_facebook_account_id', fbAccountId);
    if (igAccountId) await SecureStore.setItemAsync('zernio_instagram_account_id', igAccountId);
  }

  isConfigured(): boolean {
    return !!this.apiKey && (!!this.fbAccountId || !!this.igAccountId);
  }

  /**
   * Publish video to Facebook via Zernio
   */
  async publishToFacebook(request: PublishRequest): Promise<PublishReceipt> {
    if (!this.isConfigured() || !this.fbAccountId) {
      throw new Error('Zernio Facebook not configured');
    }

    // Upload video
    const uploadId = await this.uploadVideo(request.mp4FileUri);

    // Create Facebook post
    const postId = await this.createFacebookPost(uploadId, request);

    let commentId: string | undefined = undefined;
    if (request.postEngagementComment) {
      commentId = (await this.postComment(postId, this.generateEngagementComment(request), 'facebook')) ?? undefined;
    }

    return {
      platform: 'facebook' as SocialPlatform,
      remoteId: postId,
      remoteUrl: `https://facebook.com/${postId}`,
      privacyObserved: request.privacyStatus.toLowerCase(),
      commentPostedId: commentId,
      publishedAtEpochMs: Date.now(),
    };
  }

  /**
   * Publish video to Instagram via Zernio
   */
  async publishToInstagram(request: PublishRequest, isReel: boolean = true): Promise<PublishReceipt> {
    if (!this.isConfigured() || !this.igAccountId) {
      throw new Error('Zernio Instagram not configured');
    }

    // Upload video
    const uploadId = await this.uploadVideo(request.mp4FileUri);

    // Create Instagram post
    const postId = await this.createInstagramPost(uploadId, request, isReel);

    let commentId: string | undefined = undefined;
    if (request.postEngagementComment) {
      commentId = (await this.postComment(postId, this.generateEngagementComment(request), 'instagram')) ?? undefined;
    }

    return {
      platform: 'instagram' as SocialPlatform,
      remoteId: postId,
      remoteUrl: `https://instagram.com/${isReel ? 'reel' : 'p'}/${postId}`,
      privacyObserved: request.privacyStatus.toLowerCase(),
      commentPostedId: commentId,
      publishedAtEpochMs: Date.now(),
    };
  }

  /**
   * Upload video file to Zernio
   */
  private async uploadVideo(videoFile: string): Promise<string> {
    const url = `${ZERNIO_CONFIG.baseUrl}/media/upload`;

    const formData = new FormData();
    formData.append('api_key', this.apiKey);
    formData.append('file', {
      uri: videoFile,
      type: 'video/mp4',
      name: 'video.mp4',
    } as any);

    const response = await this.client.post(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });

    const data: ZernioUploadResponse = response.data;
    if (data.error) throw new Error(`Zernio upload failed: ${data.error}`);
    if (!data.upload_id) throw new Error('Zernio upload failed: No upload_id returned');

    return data.upload_id;
  }

  /**
   * Create Facebook post via Zernio
   */
  private async createFacebookPost(uploadId: string, request: PublishRequest): Promise<string> {
    const url = `${ZERNIO_CONFIG.baseUrl}/facebook/post`;

    const body = {
      api_key: this.apiKey,
      account_id: this.fbAccountId,
      upload_id: uploadId,
      message: request.descriptionOrCaption,
      title: request.title,
      published: request.privacyStatus !== 'scheduled',
      scheduled_publish_time: request.scheduledPublishAtIso,
    };

    const response = await this.client.post(url, body, {
      headers: { 'Content-Type': 'application/json' },
    });

    const data: ZernioPostResponse = response.data;
    if (data.error) throw new Error(`Zernio Facebook post failed: ${data.error}`);
    if (!data.post_id) throw new Error('Zernio Facebook post failed: No post_id returned');

    return data.post_id;
  }

  /**
   * Create Instagram post via Zernio
   */
  private async createInstagramPost(uploadId: string, request: PublishRequest, isReel: boolean): Promise<string> {
    const url = `${ZERNIO_CONFIG.baseUrl}/instagram/post`;

    const body = {
      api_key: this.apiKey,
      account_id: this.igAccountId,
      upload_id: uploadId,
      caption: request.descriptionOrCaption,
      media_type: isReel ? 'REEL' : 'IMAGE',
      published: request.privacyStatus !== 'scheduled',
      scheduled_publish_time: request.scheduledPublishAtIso,
    };

    const response = await this.client.post(url, body, {
      headers: { 'Content-Type': 'application/json' },
    });

    const data: ZernioPostResponse = response.data;
    if (data.error) throw new Error(`Zernio Instagram post failed: ${data.error}`);
    if (!data.post_id) throw new Error('Zernio Instagram post failed: No post_id returned');

    return data.post_id;
  }

  /**
   * Post comment via Zernio
   */
  private async postComment(postId: string, comment: string, platform: 'facebook' | 'instagram'): Promise<string | null> {
    const url = `${ZERNIO_CONFIG.baseUrl}/${platform}/comment`;

    const body = {
      api_key: this.apiKey,
      post_id: postId,
      message: comment,
    };

    try {
      const response = await this.client.post(url, body, {
        headers: { 'Content-Type': 'application/json' },
      });

      const data: ZernioCommentResponse = response.data;
      if (data.error) return null;
      return data.comment_id || null;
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
   * Validate Zernio API key
   */
  async validateApiKey(): Promise<boolean> {
    try {
      const url = `${ZERNIO_CONFIG.baseUrl}/account?api_key=${this.apiKey}`;
      const response = await this.client.get(url);
      return response.status === 200;
    } catch {
      return false;
    }
  }
}

// Singleton instance
export const zernioPublisher = new ZernioPublisher();