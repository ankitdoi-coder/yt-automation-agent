import { Ionicons } from '@expo/vector-icons';

// Valid Ionicons names that we use in the app
const VALID_ICONS = new Set([
  // Navigation & UI
  'arrow-back',
  'chevron-back',
  'chevron-forward',
  'chevron-down',
  'chevron-up',
  'close',
  'menu',
  'more',
  'search',
  'add',
  'remove',
  'checkmark',
  'checkmark-circle',
  'close-circle',
  'information-circle',
  'warning',
  'alert-circle',
  'help-circle',
  'settings',
  'cog',
  'build',
  
  // Media & Playback
  'play',
  'pause',
  'stop',
  'play-circle',
  'pause-circle',
  'play-circle-outline',
  'play-circle-sharp',
  'videocam',
  'videocam-outline',
  'film',
  'film-outline',
  'musical-notes',
  'musical-note',
  'volume-high',
  'volume-mute',
  'volume-off',
  
  // Social & Platform
  'logo-youtube',
  'logo-facebook',
  'logo-instagram',
  'logo-twitter',
  'logo-github',
  'logo-linkedin',
  'share',
  'share-social',
  'link',
  'globe',
  
  // UI Elements
  'home',
  'home-outline',
  'grid',
  'grid-outline',
  'list',
  'list-outline',
  'card',
  'card-outline',
  'image',
  'image-outline',
  'document-text',
  'document-text-outline',
  'folder-open',
  'folder',
  'archive',
  'archive-outline',
  'download',
  'cloud-download',
  'cloud-upload',
  'upload',
  'refresh',
  'sync',
  'sync-circle',
  
  // Time & Scheduling
  'time',
  'timer',
  'alarm',
  'calendar',
  'calendar-outline',
  'clock',
  'clock-outline',
  'schedule',
  
  // Communication
  'chatbubble',
  'chatbubble-outline',
  'chatbubbles',
  'mail',
  'mail-outline',
  'send',
  'send-outline',
  'notifications',
  'notifications-outline',
  'notifications-off',
  'bell',
  'bell-outline',
  
  // User & Profile
  'person',
  'person-outline',
  'person-add',
  'person-add-outline',
  'people',
  'people-outline',
  'id-card',
  'id-card-outline',
  'finger-print',
  'face-id',
  
  // Content & Media
  'image',
  'images',
  'photo',
  'camera',
  'camera-outline',
  'videocam',
  'videocam-outline',
  'sparkles',
  'sparkles-sharp',
  'star',
  'star-outline',
  'star-half',
  'heart',
  'heart-outline',
  'bookmark',
  'bookmark-outline',
  'ribbon',
  'trophy',
  'medal',
  
  // Education & Quiz
  'school',
  'school-outline',
  'book',
  'book-outline',
  'library',
  'library-outline',
  'bulb',
  'bulb-outline',
  'help-circle',
  'help-circle-outline',
  'information-circle',
  'information-circle-outline',
  'quiz-outline',
  'document-text',
  'document-text-outline',
  'create',
  'create-outline',
  'pencil',
  'pencil-outline',
  'brush',
  'brush-outline',
  
  // Status & Feedback
  'checkmark',
  'checkmark-circle',
  'checkmark-circle-outline',
  'checkmark-done',
  'checkmark-done-outline',
  'close',
  'close-circle',
  'close-circle-outline',
  'close-outline',
  'remove',
  'remove-circle',
  'remove-circle-outline',
  'trash',
  'trash-outline',
  'trash-bin',
  'warning',
  'alert',
  'error',
  'information',
  'information-circle',
  'information-circle-outline',
  'help',
  'help-outline',
  
  // Navigation & Actions
  'arrow-back',
  'arrow-forward',
  'arrow-up',
  'arrow-down',
  'arrow-up-circle',
  'arrow-down-circle',
  'arrow-left',
  'arrow-right',
  'chevron-back',
  'chevron-forward',
  'chevron-up',
  'chevron-down',
  'expand',
  'contract',
  'expand-outline',
  'contract-outline',
  'swap-horizontal',
  'swap-vertical',
  'move',
  'drag',
  'reorder',
  'reorder-two',
  'reorder-three',
  
  // Shapes & Symbols
  'circle',
  'circle-outline',
  'square',
  'square-outline',
  'triangle',
  'triangle-outline',
  'diamond',
  'diamond-outline',
  'hexagon',
  'hexagon-outline',
  'star',
  'star-outline',
  'star-half',
  'sparkles',
  'sparkles-sharp',
  'sparkles-outline',
  'flash',
  'flash-outline',
  'bolt',
  'bolt-outline',
  'sunny',
  'sunny-outline',
  'moon',
  'moon-outline',
  'partly-sunny',
  'cloud',
  'cloud-outline',
  'rainy',
  'snow',
  'thunderstorm',
  
  // Device & Hardware
  'phone-portrait',
  'phone-landscape',
  'tablet-portrait',
  'tablet-landscape',
  'laptop',
  'desktop',
  'tv',
  'tv-outline',
  'monitor',
  'printer',
  'headset',
  'headset-outline',
  'bluetooth',
  'wifi',
  'wifi-outline',
  'signal',
  'signal-outline',
  'battery-full',
  'battery-half',
  'battery-low',
  'battery-charging',
  'battery-dead',
  'power',
  'power-outline',
  
  // Finance & Business
  'cash',
  'cash-outline',
  'card',
  'card-outline',
  'wallet',
  'wallet-outline',
  'pricetag',
  'pricetag-outline',
  'receipt',
  'receipt-outline',
  'calculator',
  'calculator-outline',
  'briefcase',
  'briefcase-outline',
  'storefront',
  'storefront-outline',
  'business',
  'business-outline',
  
  // Health & Fitness
  'fitness',
  'heart',
  'heart-outline',
  'heart-half',
  'pulse',
  'medkit',
  'medkit-outline',
  'body',
  'body-outline',
  'nutrition',
  'nutrition-outline',
  'water',
  'water-outline',
  
  // Science & Tech
  'atomic',
  'atom',
  'planet',
  'telescope',
  'rocket',
  'rocket-outline',
  'beaker',
  'beaker-outline',
  'flask',
  'flask-outline',
  'magnet',
  'magnet-outline',
  'construct',
  'construct-outline',
  'code',
  'code-outline',
  'code-slash',
  'code-slash-outline',
  'terminal',
  'terminal-outline',
  
  // Misc
  'more',
  'more-horizontal',
  'more-vertical',
  'ellipsis-horizontal',
  'ellipsis-vertical',
  'grid',
  'grid-outline',
  'apps',
  'apps-outline',
  'keypad',
  'calculator',
  'calculator-outline',
  'lock-closed',
  'lock-open',
  'key',
  'key-outline',
  'finger-print',
  'face-id',
  'scan',
  'scan-outline',
  'qr-code',
  'qr-code-outline',
  'barcode',
  'barcode-outline',
  'filter',
  'filter-outline',
  'funnel',
  'funnel-outline',
  'sort',
  'sort-outline',
  'shuffle',
  'shuffle-outline',
  'repeat',
  'repeat-outline',
  'loop',
  'infinite',
  'infinite-outline',
  'git-branch',
  'git-branch-outline',
  'git-commit',
  'git-commit-outline',
  'git-merge',
  'git-merge-outline',
  'git-network',
  'git-network-outline',
  'git-pull-request',
  'git-pull-request-outline',
  'git-compare',
  'git-compare-outline',
]);

// Icon name mappings for common aliases
const ICON_ALIASES: Record<string, string> = {
  'quiz': 'help-circle',
  'quiz-outline': 'help-circle-outline',
  'test': 'help-circle',
  'exam': 'school',
  'exam-outline': 'school-outline',
  'question': 'help-circle',
  'question-outline': 'help-circle-outline',
  'question-mark': 'help-circle',
  'faq': 'help-circle',
  'help': 'help-circle',
  'support': 'help-circle',
  'play-icon': 'play-circle',
  'pause-icon': 'pause-circle',
  'stop-icon': 'stop-circle',
  'record': 'record-circle',
  'record-outline': 'record-circle-outline',
  'mic': 'mic',
  'mic-outline': 'mic-outline',
  'mic-off': 'mic-off',
  'volume': 'volume-high',
  'volume-off': 'volume-off',
  'mute': 'volume-off',
  'unmute': 'volume-high',
  'download-icon': 'cloud-download',
  'upload-icon': 'cloud-upload',
  'share-icon': 'share-social',
  'edit': 'create',
  'edit-outline': 'create-outline',
  'delete-icon': 'trash',
  'delete-outline': 'trash-outline',
  'save': 'save',
  'save-outline': 'save-outline',
  'copy': 'copy',
  'copy-outline': 'copy-outline',
  'paste': 'paste',
  'cut': 'cut',
  'undo': 'undo',
  'redo': 'redo',
  'search': 'search',
  'search-outline': 'search-outline',
  'filter': 'filter',
  'filter-outline': 'filter-outline',
  'sort': 'sort',
  'sort-outline': 'sort-outline',
  'menu': 'menu',
  'menu-outline': 'menu-outline',
  'more': 'more',
  'more-horizontal': 'more-horizontal',
  'more-vertical': 'more-vertical',
  'settings': 'settings',
  'settings-outline': 'settings-outline',
  'cog': 'cog',
  'gear': 'settings',
  'home': 'home',
  'home-outline': 'home-outline',
  'back': 'arrow-back',
  'forward': 'arrow-forward',
  'next': 'chevron-forward',
  'previous': 'chevron-back',
  'previous-outline': 'chevron-back-outline',
  'next-outline': 'chevron-forward-outline',
  'up': 'chevron-up',
  'down': 'chevron-down',
  'left': 'chevron-back',
  'right': 'chevron-forward',
  'close': 'close',
  'close-outline': 'close-outline',
  'cancel': 'close',
  'cancel-outline': 'close-outline',
  'check': 'checkmark',
  'check-outline': 'checkmark-circle-outline',
  'success': 'checkmark-circle',
  'error': 'close-circle',
  'error-outline': 'close-circle-outline',
  'warning': 'alert-circle',
  'warning-outline': 'alert-circle-outline',
  'info': 'information-circle',
  'info-outline': 'information-circle-outline',
  'help-outline': 'help-circle-outline',
};

/**
 * Safely resolve an icon name to a valid Ionicons name
 */
export function resolveIconName(iconName: string | undefined | null): React.ComponentProps<typeof Ionicons>['name'] {
  if (!iconName) return 'help-circle';
  
  const normalized = iconName.toLowerCase().trim();
  
  // Direct match
  if (VALID_ICONS.has(normalized)) {
    return normalized as React.ComponentProps<typeof Ionicons>['name'];
  }
  
  // Check aliases
  if (ICON_ALIASES[normalized]) {
    return ICON_ALIASES[normalized] as React.ComponentProps<typeof Ionicons>['name'];
  }
  
  // Try common variations
  const variations = [
    normalized,
    `${normalized}-outline`,
    `${normalized}-sharp`,
    `logo-${normalized}`,
    `${normalized}-logo`,
  ];
  
  for (const variant of variations) {
    if (VALID_ICONS.has(variant)) {
      return variant as React.ComponentProps<typeof Ionicons>['name'];
    }
  }
  
  // Fallback
  console.warn(`Invalid icon name: "${iconName}", falling back to "help-circle"`);
  return 'help-circle';
}

/**
 * Safe Ionicons wrapper component that validates icon names
 */
import React from 'react';

interface SafeIoniconsProps {
  name: string | undefined | null;
  size?: number;
  color?: string;
  style?: any;
  [key: string]: any;
}

export const SafeIonicons: React.FC<SafeIoniconsProps> = ({ 
  name, 
  size = 24, 
  color, 
  style,
  ...props 
}) => {
  const safeName = resolveIconName(name);
  
  return (
    <Ionicons
      name={safeName as any}
      size={size}
      color={color}
      style={style}
      {...props}
    />
  );
}

/**
 * Hook for getting safe icon names
 */
export function useSafeIcon() {
  return {
    resolve: resolveIconName,
  };
}

export default SafeIonicons;