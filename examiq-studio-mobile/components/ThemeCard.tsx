import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VisualTheme, OutputProfile, getTheme } from '@/constants/themes';
import { useTheme } from '@/hooks/useTheme';

interface ThemeCardProps {
  themeId: VisualTheme;
  selectedProfile: OutputProfile;
  isSelected: boolean;
  onPress: () => void;
  showPreview?: boolean;
}

export const ThemeCard: React.FC<ThemeCardProps> = ({
  themeId,
  selectedProfile,
  isSelected,
  onPress,
  showPreview = true,
}) => {
  const theme = getTheme(themeId);
  const { colors } = useTheme();

  if (!theme) {
    return null;
  }

  const isSupported = theme.supportedProfiles.includes(selectedProfile);

  if (!isSupported && !isSelected) {
    return null; // Hide unsupported themes unless selected
  }

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor: isSelected ? '#F5F3FF' : colors.surface,
          borderColor: isSelected ? colors.primary : colors.border,
          borderWidth: isSelected ? 2 : 1,
        },
        !isSupported && styles.cardDisabled,
      ]}
      onPress={isSupported ? onPress : undefined}
      disabled={!isSupported}
      activeOpacity={0.9}
    >
      <View style={styles.header}>
        <View style={styles.colorPalette}>
          {Object.entries(theme.palette).slice(0, 5).map(([key, hex]) => (
            <View
              key={key}
              style={[
                styles.colorCircle,
                { backgroundColor: typeof hex === 'string' ? hex : hex[0], borderColor: colors.border },
              ]}
            />
          ))}
        </View>
        <View style={styles.titleContainer}>
          <Text
            style={[
              styles.title,
              { color: isSelected ? colors.primary : colors.text },
            ]}
            numberOfLines={1}
          >
            {theme.displayName}
          </Text>
          <Text style={[styles.themeId, { color: colors.textSecondary }]} numberOfLines={1}>
            {themeId}
          </Text>
        </View>
        {isSelected && (
          <View style={[styles.checkBadge, { backgroundColor: colors.primary }]}>
            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
          </View>
        )}
      </View>

      {showPreview && (
        <View style={[styles.preview, { borderTopColor: colors.border }]}>
          <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>Preview Colors</Text>
          <View style={styles.previewRow}>
            {[
              { label: 'Primary', color: theme.palette.primaryHex },
              { label: 'Background', color: theme.palette.backgroundHex },
              { label: 'Accent', color: theme.palette.accentHex },
              { label: 'Correct', color: theme.palette.correctHex },
              { label: 'Text', color: theme.palette.textHex },
            ].map(({ label, color }) => (
              <View key={label} style={styles.previewItem}>
                <View style={[styles.previewColor, { backgroundColor: color, borderColor: colors.border }]} />
                <Text style={[styles.previewLabelSmall, { color: colors.textSecondary }]}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {!isSupported && (
        <View style={[styles.unsupportedBanner, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
          <Text style={[styles.unsupportedText, { color: colors.error }]}>
            Not compatible with {selectedProfile}
          </Text>
        </View>
      )}

      {isSelected && (
        <View style={[styles.applyButton, { backgroundColor: colors.primary }]}>
          <Text style={styles.applyButtonText}>Applied</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#1A1D2E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardDisabled: {
    opacity: 0.6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  colorPalette: {
    flexDirection: 'row',
    gap: 4,
  },
  colorCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
  },
  titleContainer: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  themeId: {
    fontSize: 12,
    marginTop: 2,
  },
  checkBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: {
    paddingTop: 12,
    borderTopWidth: 1,
  },
  previewLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  previewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  previewItem: {
    alignItems: 'center',
    minWidth: 54,
  },
  previewColor: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    marginBottom: 4,
  },
  previewLabelSmall: {
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '500',
  },
  unsupportedBanner: {
    marginTop: 12,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  unsupportedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  applyButton: {
    marginTop: 12,
    padding: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  applyButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default ThemeCard;
