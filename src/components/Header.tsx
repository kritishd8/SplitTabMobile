import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';

interface HeaderProps {
  currentStep: number;
  onStepPress?: (step: number) => void;
  canAccessStep?: (step: number) => boolean;
}

export const Header: React.FC<HeaderProps> = ({ 
  currentStep, 
  onStepPress, 
  canAccessStep = () => true 
}) => {
  const steps = [
    { number: 1, title: 'Items' },
    { number: 2, title: 'People' },
    { number: 3, title: 'Assign' },
    { number: 4, title: 'Summary' }
  ];

  return (
    <View style={styles.header}>
      <View style={styles.logo}>
        <View style={styles.logoIcon}>
          <View style={styles.logoLeft} />
          <View style={styles.logoRight} />
          <View style={styles.logoDivider} />
        </View>
        <Text style={styles.logoText}>SplitTab</Text>
      </View>
      
      <View style={styles.stepDots}>
        {steps.map((step) => (
          <TouchableOpacity
            key={step.number}
            style={[
              styles.stepDot,
              step.number === currentStep && styles.stepDotActive,
              step.number < currentStep && styles.stepDotDone
            ]}
            onPress={() => {
              if (canAccessStep(step.number) && onStepPress) {
                onStepPress(step.number);
              }
            }}
            disabled={!canAccessStep(step.number)}
          >
            <Text style={styles.stepDotText} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    paddingHorizontal: SIZES.padding,
    borderBottomColor: COLORS.border,
    borderBottomWidth: 1,
    backgroundColor: COLORS.bg,
  },
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoIcon: {
    width: 20,
    height: 20,
    position: 'relative',
  },
  logoLeft: {
    position: 'absolute',
    left: 0,
    top: 2,
    width: 8,
    height: 16,
    backgroundColor: COLORS.accent,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  logoRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 8,
    height: 20,
    backgroundColor: COLORS.accent,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  logoDivider: {
    position: 'absolute',
    left: 9,
    top: 0,
    width: 2,
    height: 20,
    backgroundColor: COLORS.accent,
  },
  logoText: {
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    fontSize: FONT_SIZES.lg,
    color: COLORS.accent,
    letterSpacing: -0.5,
  },
  stepDots: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.border,
    borderColor: COLORS.border,
    borderWidth: 1,
  },
  stepDotActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
    transform: [{ scale: 1.3 }],
  },
  stepDotDone: {
    backgroundColor: COLORS.textDim,
    borderColor: COLORS.textDim,
  },
  stepDotText: {
    fontSize: 1,
  },
});
