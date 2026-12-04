import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: TextStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  style,
  textStyle,
}) => {
  const getButtonStyle = (): ViewStyle => {
    const baseStyle: ViewStyle = {
      borderRadius: SIZES.radiusSm,
      padding: SIZES.paddingSm,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      opacity: disabled ? 0.5 : 1,
    };

    switch (variant) {
      case 'primary':
        return {
          ...baseStyle,
          backgroundColor: COLORS.accent,
        };
      case 'secondary':
        return {
          ...baseStyle,
          backgroundColor: 'transparent',
          borderColor: COLORS.border,
          borderWidth: 1,
        };
      case 'ghost':
        return {
          ...baseStyle,
          backgroundColor: COLORS.surface2,
          borderColor: COLORS.border,
          borderWidth: 1,
          borderStyle: 'dashed',
        };
      case 'danger':
        return {
          ...baseStyle,
          backgroundColor: 'transparent',
          borderColor: COLORS.danger,
          borderWidth: 1,
        };
      default:
        return baseStyle;
    }
  };

  const getTextStyle = (): TextStyle => {
    const baseStyle: TextStyle = {
      fontFamily: FONT_FAMILY.medium,
      fontSize: FONT_SIZES.base,
    };

    switch (variant) {
      case 'primary':
        return {
          ...baseStyle,
          color: COLORS.bg,
        };
      case 'secondary':
      case 'ghost':
        return {
          ...baseStyle,
          color: COLORS.text,
        };
      case 'danger':
        return {
          ...baseStyle,
          color: COLORS.danger,
        };
      default:
        return baseStyle;
    }
  };

  return (
    <TouchableOpacity
      style={[getButtonStyle(), style]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
    >
      <Text style={[getTextStyle(), textStyle]}>{title}</Text>
    </TouchableOpacity>
  );
};
