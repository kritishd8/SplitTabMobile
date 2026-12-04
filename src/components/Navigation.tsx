import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Button } from './Button';
import { COLORS, SIZES } from '../constants/theme';

interface NavigationProps {
  showBack?: boolean;
  showNext?: boolean;
  nextLabel?: string;
  prevLabel?: string;
  onBack?: () => void;
  onNext?: () => void;
  nextDisabled?: boolean;
}

export const Navigation: React.FC<NavigationProps> = ({
  showBack = false,
  showNext = false,
  nextLabel = 'Next →',
  prevLabel = '← Back',
  onBack,
  onNext,
  nextDisabled = false,
}) => {
  return (
    <View style={styles.navFooter}>
      {showBack && onBack && (
        <Button
          title={prevLabel}
          onPress={onBack}
          variant="secondary"
          style={[styles.backButton, !showNext && styles.fullButton]}
        />
      )}
      
      {showNext && onNext && (
        <Button
          title={nextLabel}
          onPress={onNext}
          variant="primary"
          style={[styles.nextButton, !showBack && styles.fullButton]}
          disabled={nextDisabled}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  navFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    flexDirection: 'row',
    gap: 10,
    backgroundColor: COLORS.bg,
    paddingHorizontal: SIZES.padding,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  backButton: {
    flex: 1,
  },
  nextButton: {
    flex: 2,
  },
  fullButton: {
    flex: 1,
  },
});
