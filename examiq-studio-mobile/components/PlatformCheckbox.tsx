import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SocialPlatform } from '@/types';
import { useTheme } from '@/hooks/useTheme';

interface PlatformCheckboxProps {
  platform: SocialPlatform;
  label: string;
  subtitle: string;
  isSelected: boolean;
  onCheckedChange: (checked: boolean) => void;
  enabled: boolean;
  icon?: any;
}

const PLATFORM_INFO: Record<SocialPlatform, { color: string; iconName: string }> = {
  youtube: { color: '#EF4444', iconName: 'logo-youtube' },
  facebook: { color: '#1877F2', iconName: 'logo-facebook' },
  instagram: { color: '#E4405F', iconName: 'logo-instagram' },
  zernio: { color: '#6366F1', iconName: 'flash' },
  export_bundle_telegram: { color: '#0088CC', iconName: 'send' },
};

function isImageUri(value: string): boolean {
  return (
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('file:') ||
    value.startsWith('data:') ||
    value.startsWith('/')
  );
}

export const PlatformCheckbox: React.FC<PlatformCheckboxProps> = ({
  platform,
  label,
  subtitle,
  isSelected,
  onCheckedChange,
  enabled,
  icon,
}) => {
  const { colors } = useTheme();
  const platformInfo = PLATFORM_INFO[platform] || { color: colors.primary, iconName: 'share-social' };

  const renderPlatformIcon = () => {
    if (typeof icon === 'string' && icon.trim().length > 0) {
      if (isImageUri(icon)) {
        return <Image source={{ uri: icon }} style={styles.platformIcon} resizeMode="contain" />;
      }
      return <Ionicons name={icon as any} size={26} color={platformInfo.color} />;
    }
    if (icon) {
      return <Image source={icon} style={styles.platformIcon} resizeMode="contain" />;
    }
    return <Ionicons name={platformInfo.iconName as any} size={26} color={platformInfo.color} />;
  };

  return (
    <TouchableOpacity
      style={[
        styles.container,
        {
          backgroundColor: !enabled
            ? colors.surfaceContainer
            : isSelected
            ? '#F5F3FF'
            : colors.surface,
          borderColor: isSelected && enabled ? colors.primary : colors.border,
          borderWidth: isSelected && enabled ? 2 : 1,
        },
        !enabled && styles.disabled,
      ]}
      onPress={enabled ? () => onCheckedChange(!isSelected) : undefined}
      activeOpacity={0.8}
      disabled={!enabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isSelected && enabled, disabled: !enabled }}
    >
      <View style={[styles.iconContainer, { backgroundColor: `${platformInfo.color}1A` }]}>
        {renderPlatformIcon()}
        {isSelected && enabled && (
          <View
            style={[
              styles.checkOverlay,
              { backgroundColor: colors.success, borderColor: colors.surface },
            ]}
          >
            <Ionicons name="checkmark" size={12} color="#FFFFFF" />
          </View>
        )}
      </View>

      <View style={styles.textContainer}>
        <Text
          style={[
            styles.label,
            { color: enabled ? colors.text : colors.textSecondary },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
        <Text
          style={[styles.subtitle, { color: colors.textSecondary }]}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </View>

      {!enabled ? (
        <View style={[styles.lockBadge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="lock-closed" size={16} color={colors.textSecondary} />
        </View>
      ) : (
        <View
          style={[
            styles.checkboxIndicator,
            isSelected
              ? { backgroundColor: colors.primary, borderColor: colors.primary }
              : { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {isSelected && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  disabled: {
    opacity: 0.72,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  platformIcon: {
    width: 26,
    height: 26,
  },
  checkOverlay: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  textContainer: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  lockBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default PlatformCheckbox;
