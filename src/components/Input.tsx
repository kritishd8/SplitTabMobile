import React from 'react';
import { TextInput, TextInputProps, StyleSheet, ViewStyle } from 'react-native';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';

interface InputProps extends TextInputProps {
  style?: ViewStyle;
}

export const Input: React.FC<InputProps> = ({ style, ...props }) => {
  return (
    <TextInput
      style={[styles.input, style]}
      placeholderTextColor={COLORS.textDim}
      {...props}
      value={props.value === '' ? '' : props.value}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    backgroundColor: COLORS.surface2,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radiusSm,
    color: COLORS.text,
    fontFamily: FONT_FAMILY.regular,
    fontSize: FONT_SIZES.base,
    padding: SIZES.paddingXs,
  },
});
