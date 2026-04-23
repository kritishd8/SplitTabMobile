import React from 'react';
import { StyleSheet } from 'react-native';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  surface: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radius,
    padding: SIZES.paddingSm,
  },
  surface2: {
    backgroundColor: COLORS.surface2,
  },
  text: {
    color: COLORS.text,
    fontFamily: FONT_FAMILY.regular,
  },
  textMuted: {
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY.regular,
  },
  textDim: {
    color: COLORS.textDim,
    fontFamily: FONT_FAMILY.regular,
  },
  accent: {
    color: COLORS.accent,
    fontFamily: FONT_FAMILY.bold,
  },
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
  button: {
    borderRadius: SIZES.radiusSm,
    padding: SIZES.paddingSm,
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: FONT_FAMILY.medium,
    fontSize: FONT_SIZES.base,
    minHeight: 48,
  },
  buttonPrimary: {
    backgroundColor: COLORS.accent,
  },
  buttonSecondary: {
    backgroundColor: 'transparent',
    borderColor: COLORS.border,
    borderWidth: 1,
  },
  buttonText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: FONT_SIZES.base,
  },
  buttonTextPrimary: {
    color: COLORS.bg,
  },
  buttonTextSecondary: {
    color: COLORS.text,
  },
});
