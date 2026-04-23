import React, { useState } from 'react';
import { View, Alert, StyleSheet, PanResponder, Animated } from 'react-native';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { ItemsScreen } from './screens/ItemsScreen';
import { PeopleScreen } from './screens/PeopleScreen';
import { AssignScreen } from './screens/AssignScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { COLORS, SIZES } from './constants/theme';
import { isFullyAssigned, getAssignmentProgress } from './utils/calculations';
import { showErrorToast } from './utils/toast';
import { hapticMedium } from './utils/haptics';

const AppContent: React.FC = () => {
  const { state, dispatch } = useApp();
  const [validationError, setValidationError] = useState<string | null>(null);
  const swipeAnimation = new Animated.Value(0);
  const opacityAnimation = new Animated.Value(1);

  // Handle swipe gestures
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gestureState) => {
      // Only respond to horizontal swipes
      return Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 10;
    },
    onPanResponderMove: (_, gestureState) => {
      // Animate the content as user swipes
      swipeAnimation.setValue(gestureState.dx);
      // Reduce opacity slightly during swipe
      const opacity = Math.max(0.7, 1 - Math.abs(gestureState.dx) / 200);
      opacityAnimation.setValue(opacity);
    },
    onPanResponderRelease: (_, gestureState) => {
      const swipeThreshold = 50;
      
      if (gestureState.dx > swipeThreshold) {
        // Swipe right (go back)
        if (state.step > 1) {
          hapticMedium();
          // Animate back to 0, then navigate
          Animated.parallel([
            Animated.timing(swipeAnimation, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(opacityAnimation, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start(() => {
            prevStep();
          });
        } else {
          // Animate back to 0 if can't go back
          Animated.parallel([
            Animated.spring(swipeAnimation, {
              toValue: 0,
              useNativeDriver: true,
              tension: 100,
              friction: 8,
            }),
            Animated.spring(opacityAnimation, {
              toValue: 1,
              useNativeDriver: true,
              tension: 100,
              friction: 8,
            }),
          ]).start();
        }
      } else if (gestureState.dx < -swipeThreshold) {
        // Swipe left (go next) - only if not on summary page
        if (state.step < 4) {
          hapticMedium();
          Animated.parallel([
            Animated.timing(swipeAnimation, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(opacityAnimation, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start(() => {
            nextStep();
          });
        } else {
          // Animate back to 0 if on summary page
          Animated.parallel([
            Animated.spring(swipeAnimation, {
              toValue: 0,
              useNativeDriver: true,
              tension: 100,
              friction: 8,
            }),
            Animated.spring(opacityAnimation, {
              toValue: 1,
              useNativeDriver: true,
              tension: 100,
              friction: 8,
            }),
          ]).start();
        }
      } else {
        // Animate back to 0 if threshold not met
        Animated.parallel([
          Animated.spring(swipeAnimation, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(opacityAnimation, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
        ]).start();
      }
    },
  });

  const validateStep = (step: number): string | null => {
    if (step === 1) {
      if (state.items.length === 0) return 'Add at least one item first.';
      if (!state.items.every(i => i.name.trim())) return 'All items need a name.';
    } else if (step === 2) {
      if (!state.people.length || state.people.length < 1) {
        return 'Need at least 1 person.';
      }
    } else if (step === 4) {
      if (!isFullyAssigned(state.items, state.assignments)) {
        return 'Assign all items before viewing summary.';
      }
    }
    return null;
  };

  const canAccessStep = (step: number): boolean => {
    if (step <= state.step) return true;
    if (step === state.step + 1) return true;
    return false;
  };

  const goToStep = (step: number) => {
    const error = validateStep(step);
    if (error) {
      showErrorToast(error);
      return;
    }
    
    dispatch({ type: 'SET_STEP', payload: step });
  };

  const nextStep = () => {
    hapticMedium();
    
    if (state.step === 3) {
      // Check if all items are fully assigned
      if (isFullyAssigned(state.items, state.assignments)) {
        // Go to summary
        dispatch({ type: 'SET_STEP', payload: 4 });
      } else {
        // Cycle to next person
        const nextPersonIndex = (state.currentAssignPerson + 1) % state.people.length;
        dispatch({ type: 'SET_CURRENT_ASSIGN_PERSON', payload: nextPersonIndex });
      }
      return;
    }
    
    const nextStepNum = state.step + 1;
    const error = validateStep(nextStepNum);
    if (error) {
      showErrorToast(error);
      return;
    }
    
    dispatch({ type: 'SET_STEP', payload: nextStepNum });
  };

  const prevStep = () => {
    hapticMedium();
    
    if (state.step === 3) {
      // Check if we're on the first person
      if (state.currentAssignPerson === 0) {
        // Go to step 2
        dispatch({ type: 'SET_STEP', payload: 2 });
      } else {
        // Go to previous person
        const prevPersonIndex = state.currentAssignPerson - 1;
        dispatch({ type: 'SET_CURRENT_ASSIGN_PERSON', payload: prevPersonIndex });
      }
      return;
    }
    
    dispatch({ type: 'SET_STEP', payload: Math.max(1, state.step - 1) });
  };

  const getNextLabel = (): string => {
    if (state.step === 1) return 'Next: People →';
    if (state.step === 2) return 'Next: Assign →';
    if (state.step === 3) {
      if (isFullyAssigned(state.items, state.assignments)) {
        return 'Next: Summary →';
      } else {
        const nextPerson = state.people[(state.currentAssignPerson + 1) % state.people.length];
        return `Next: ${nextPerson.name} →`;
      }
    }
    return 'Next →';
  };

  const getPrevLabel = (): string => {
    if (state.step === 3) {
      if (state.currentAssignPerson === 0) {
        return '← Back: People';
      } else {
        const prevPerson = state.people[state.currentAssignPerson - 1];
        return `← Back: ${prevPerson.name}`;
      }
    }
    return '← Back';
  };

  const renderScreen = () => {
    switch (state.step) {
      case 1:
        return <ItemsScreen />;
      case 2:
        return <PeopleScreen />;
      case 3:
        return <AssignScreen />;
      case 4:
        return <SummaryScreen />;
      default:
        return <ItemsScreen />;
    }
  };

  const showBack = state.step > 1;
  const showNext = state.step < 4;
  const nextDisabled = false;

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <Header
        currentStep={state.step}
        onStepPress={goToStep}
        canAccessStep={canAccessStep}
      />
      
      <Animated.View 
        style={[
          styles.content, 
          {
            transform: [{ translateX: swipeAnimation }],
            opacity: opacityAnimation
          }
        ]}
      >
        {renderScreen()}
      </Animated.View>
      
      <Navigation
        showBack={showBack}
        showNext={showNext}
        nextLabel={getNextLabel()}
        prevLabel={getPrevLabel()}
        onBack={prevStep}
        onNext={nextStep}
        nextDisabled={nextDisabled}
      />
    </View>
  );
};

export const AppNavigator: React.FC = () => {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    flex: 1,
  },
});
