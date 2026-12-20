import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SlideRenderResult, SlideKind } from '@/types';
import { useTheme } from '@/hooks/useTheme';

interface SlidePreviewProps {
  slides: SlideRenderResult[];
  onSlidePress?: (slide: SlideRenderResult) => void;
  showThumbnails?: boolean;
  aspectRatio?: number;
}

const SLIDE_KIND_LABELS: Record<SlideKind, string> = {
  hook_title: 'Hook/Title',
  quiz_question: 'Question',
  quiz_timer: 'Timer',
  quiz_answer: 'Answer',
  quiz_comment_challenge: 'Comment Challenge',
  standard_scene: 'Scene',
  cta_outro: 'CTA/Outro',
  thumbnail: 'Thumbnail',
};

export const SlidePreview: React.FC<SlidePreviewProps> = ({
  slides,
  onSlidePress,
  showThumbnails = true,
  aspectRatio,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { colors } = useTheme();

  useEffect(() => {
    if (slides.length > 0 && selectedIndex >= slides.length) {
      setSelectedIndex(slides.length - 1);
    }
  }, [slides.length, selectedIndex]);

  if (!slides || slides.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="images-outline" size={36} color={colors.textSecondary} />
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No slides to preview</Text>
      </View>
    );
  }

  const safeIndex = Math.min(selectedIndex, slides.length - 1);
  const currentSlide = slides[safeIndex];
  const inferredRatio =
    currentSlide.width > 0 && currentSlide.height > 0
      ? currentSlide.width / currentSlide.height
      : 9 / 16;
  const resolvedRatio = aspectRatio && aspectRatio > 0 ? aspectRatio : inferredRatio;
  const isPortrait = resolvedRatio < 0.85;

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {/* Main Preview */}
      <TouchableOpacity
        style={[
          styles.mainPreview,
          isPortrait ? styles.mainPreviewPortrait : styles.mainPreviewLandscape,
          {
            aspectRatio: resolvedRatio,
            backgroundColor: colors.surfaceContainer,
            borderColor: colors.border,
          },
        ]}
        onPress={() => onSlidePress?.(currentSlide)}
        activeOpacity={0.9}
      >
        <Image
          source={{ uri: currentSlide.bitmapBase64 }}
          style={styles.mainImage}
          resizeMode="contain"
        />
        <View style={styles.overlay}>
          <Text style={styles.overlayText} numberOfLines={1}>
            {SLIDE_KIND_LABELS[currentSlide.slideKind]}
            {currentSlide.questionNumber > 0 ? ` #${currentSlide.questionNumber}` : ''}
          </Text>
          <Text style={styles.overlaySubtext}>
            {safeIndex + 1} / {slides.length}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Thumbnail Strip */}
      {showThumbnails && slides.length > 1 && (
        <View style={styles.thumbnailStrip}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbnailContent}
          >
            {slides.map((slide, index) => {
              const isSelected = index === safeIndex;
              return (
                <TouchableOpacity
                  key={slide.id ?? `${slide.slideKind}_${slide.questionNumber}_${index}`}
                  style={[
                    styles.thumbnail,
                    {
                      width: isPortrait ? 54 : 84,
                      aspectRatio: resolvedRatio,
                      borderColor: isSelected ? colors.primary : colors.border,
                      backgroundColor: colors.surfaceContainer,
                    },
                  ]}
                  onPress={() => setSelectedIndex(index)}
                >
                  <Image
                    source={{ uri: slide.bitmapBase64 }}
                    style={styles.thumbnailImage}
                    resizeMode="cover"
                  />
                  <View style={styles.thumbnailOverlay}>
                    <Text style={styles.thumbnailLabel} numberOfLines={1}>
                      {SLIDE_KIND_LABELS[slide.slideKind].slice(0, 3)}
                      {slide.questionNumber > 0 ? ` ${slide.questionNumber}` : ''}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Navigation Buttons */}
      <View style={styles.navButtons}>
        <TouchableOpacity
          style={[
            styles.navButton,
            { backgroundColor: colors.surfaceContainer, borderColor: colors.border },
            safeIndex === 0 && styles.navButtonDisabled,
          ]}
          onPress={() => setSelectedIndex(Math.max(0, safeIndex - 1))}
          disabled={safeIndex === 0}
        >
          <Ionicons name="chevron-back" size={16} color={colors.text} />
          <Text style={[styles.navButtonText, { color: colors.text }]}>Previous</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.navButton,
            { backgroundColor: colors.surfaceContainer, borderColor: colors.border },
            safeIndex === slides.length - 1 && styles.navButtonDisabled,
          ]}
          onPress={() => setSelectedIndex(Math.min(slides.length - 1, safeIndex + 1))}
          disabled={safeIndex === slides.length - 1}
        >
          <Text style={[styles.navButtonText, { color: colors.text }]}>Next</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.text} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
  },
  emptyContainer: {
    padding: 36,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '500',
  },
  mainPreview: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
  },
  mainPreviewLandscape: {
    width: '100%',
  },
  mainPreviewPortrait: {
    width: 240,
    maxWidth: '100%',
    alignSelf: 'center',
  },
  mainImage: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overlayText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
    flex: 1,
    marginRight: 8,
  },
  overlaySubtext: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '600',
  },
  thumbnailStrip: {
    marginTop: 8,
  },
  thumbnailContent: {
    paddingHorizontal: 2,
    gap: 8,
  },
  thumbnail: {
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  thumbnailOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingVertical: 3,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  thumbnailLabel: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  navButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 14,
  },
  navButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  navButtonDisabled: {
    opacity: 0.45,
  },
  navButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});

export default SlidePreview;
