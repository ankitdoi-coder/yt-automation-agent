import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

/**
 * File utility functions for React Native/Expo
 */

export const FILE_EXTENSIONS = {
  video: ['mp4', 'mov', 'avi', 'mkv', 'webm'],
  audio: ['mp3', 'wav', 'aac', 'm4a', 'ogg'],
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'],
  document: ['pdf', 'txt', 'json', 'md'],
};

/**
 * Get file extension from path
 */
export function getFileExtension(path: string): string {
  return path.split('.').pop()?.toLowerCase() || '';
}

/**
 * Get file name without extension
 */
export function getFileNameWithoutExtension(path: string): string {
  const fileName = path.split('/').pop() || '';
  return fileName.replace(/\.[^/.]+$/, '');
}

/**
 * Get MIME type from extension
 */
export function getMimeType(extension: string): string {
  const ext = extension.toLowerCase();
  const mimeTypes: Record<string, string> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    avi: 'video/x-msvideo',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    aac: 'audio/aac',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    pdf: 'application/pdf',
    txt: 'text/plain',
    json: 'application/json',
    md: 'text/markdown',
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

/**
 * Check if file is video
 */
export function isVideoFile(path: string): boolean {
  const ext = getFileExtension(path);
  return FILE_EXTENSIONS.video.includes(ext);
}

/**
 * Check if file is audio
 */
export function isAudioFile(path: string): boolean {
  const ext = getFileExtension(path);
  return FILE_EXTENSIONS.audio.includes(ext);
}

/**
 * Check if file is image
 */
export function isImageFile(path: string): boolean {
  const ext = getFileExtension(path);
  return FILE_EXTENSIONS.image.includes(ext);
}

/**
 * Get file size
 */
export async function getFileSize(path: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(path);
    return info.exists ? (info.size || 0) : 0;
  } catch {
    return 0;
  }
}

/**
 * Format file size
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Create directory if not exists
 */
export async function ensureDirectory(path: string): Promise<void> {
  try {
    await FileSystem.makeDirectoryAsync(path, { intermediates: true });
  } catch (e) {
    console.warn('Failed to create directory:', e);
  }
}

/**
 * Copy file
 */
export async function copyFile(from: string, to: string): Promise<void> {
  await FileSystem.copyAsync({ from, to });
}

/**
 * Move file
 */
export async function moveFile(from: string, to: string): Promise<void> {
  await FileSystem.moveAsync({ from, to });
}

/**
 * Delete file
 */
export async function deleteFile(path: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(path, { idempotent: true });
  } catch (e) {
    console.warn('Failed to delete file:', e);
  }
}

/**
 * Read file as base64
 */
export async function readFileAsBase64(path: string): Promise<string> {
  return FileSystem.readAsStringAsync(path, { encoding: 'base64' });
}

/**
 * Write base64 to file
 */
export async function writeBase64ToFile(path: string, base64: string): Promise<void> {
  await FileSystem.writeAsStringAsync(path, base64, { encoding: 'base64' });
}

/**
 * Get cache directory
 */
export function getCacheDirectory(): string {
  return FileSystem.cacheDirectory || '';
}

/**
 * Get document directory
 */
export function getDocumentDirectory(): string {
  return FileSystem.documentDirectory || '';
}

/**
 * List files in directory
 */
export async function listFiles(path: string): Promise<string[]> {
  try {
    return await FileSystem.readDirectoryAsync(path);
  } catch {
    return [];
  }
}

/**
 * Create temporary file path
 */
export function createTempFilePath(extension: string = 'tmp'): string {
  return `${FileSystem.cacheDirectory}temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${extension}`;
}

/**
 * Check if file exists
 */
export async function fileExists(path: string): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(path);
  return info.exists;
}

/**
 * Get file info
 */
export async function getFileInfo(path: string): Promise<FileSystem.FileInfo | null> {
  try {
    return await FileSystem.getInfoAsync(path);
  } catch {
    return null;
  }
}