import React from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';

interface FormFieldProps extends TextInputProps {
  label: string;
  required?: boolean;
  onClear?: () => void;
  leftIcon?: keyof typeof Ionicons.glyphMap;
}

export function FormField({
  label,
  required = false,
  onClear,
  leftIcon,
  value,
  style,
  ...rest
}: FormFieldProps) {
  const { colors, tokens } = useTheme();

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
        {label}
        {required ? <Text style={{ color: colors.error }}> *</Text> : null}
      </Text>
      <View
        style={[
          styles.inputBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {leftIcon ? <Ionicons name={leftIcon} size={18} color={colors.textSecondary} /> : null}
        <TextInput
          value={value}
          placeholderTextColor={colors.textSecondary}
          style={[
            styles.input,
            { color: colors.text, fontFamily: tokens.fonts.medium },
            style,
          ]}
          {...rest}
        />
        {onClear && value && String(value).length > 0 ? (
          <TouchableOpacity onPress={onClear} hitSlop={8} accessibilityLabel={`Clear ${label}`}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  label: {
    fontSize: 13,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10,
  },
});
