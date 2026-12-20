import { format, formatDistanceToNow, parseISO } from 'date-fns';

/**
 * Date utility functions
 */

export function formatDate(date: Date | number | string, formatStr: string = 'MMM dd, yyyy'): string {
  const d = typeof date === 'number' ? new Date(date) : date instanceof Date ? date : parseISO(date);
  return format(d, formatStr);
}

export function formatDateTime(date: Date | number | string): string {
  return formatDate(date, 'MMM dd, yyyy HH:mm');
}

export function formatRelativeTime(date: Date | number | string): string {
  const d = typeof date === 'number' ? new Date(date) : date instanceof Date ? date : parseISO(date);
  return formatDistanceToNow(d, { addSuffix: true });
}

export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  
  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

export function formatDurationShort(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  
  if (hours > 0) {
    return `${hours}:${(minutes % 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }
  return `${minutes}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export function isToday(date: Date | number | string): boolean {
  const d = typeof date === 'number' ? new Date(date) : date instanceof Date ? date : parseISO(date);
  const today = new Date();
  return d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
}

export function isYesterday(date: Date | number | string): boolean {
  const d = typeof date === 'number' ? new Date(date) : date instanceof Date ? date : parseISO(date);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return d.getDate() === yesterday.getDate() && d.getMonth() === yesterday.getMonth() && d.getFullYear() === yesterday.getFullYear();
}

export function getTimeAgo(date: Date | number | string): string {
  const d = typeof date === 'number' ? new Date(date) : date instanceof Date ? date : parseISO(date);
  
  if (isToday(d)) {
    return `Today at ${format(d, 'HH:mm')}`;
  }
  if (isYesterday(d)) {
    return `Yesterday at ${format(d, 'HH:mm')}`;
  }
  return format(d, 'MMM dd, yyyy HH:mm');
}