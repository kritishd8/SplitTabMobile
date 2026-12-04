import React, { useMemo, useRef, useState } from 'react';
import { Alert, PanResponder, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeOut, SlideInLeft, SlideInRight, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { ItemsScreen } from './screens/ItemsScreen';
import { PeopleScreen } from './screens/PeopleScreen';
import { AssignScreen } from './screens/AssignScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { COLORS } from './constants/theme';
import { isFullyAssigned } from './utils/calculations';
import { hapticMedium } from './utils/haptics';

const AppContent: React.FC = () => {
  const { state, dispatch } = useApp();
  const reduceMotion = useReducedMotion();
  const [navigationDirection, setNavigationDirection] = useState(1);
  const ignorePageSwipeRef = useRef(false);
  const swipeActionRef = useRef<(direction: number) => void>(() => {});
  const validateCurrentStep = () => {
    if (state.step === 1) {
      if (!state.items.length) return 'Add at least one item first.';
      if (!state.items.every(item => item.name.trim())) return 'All items need a name.';
    }
    if (state.step === 2 && !state.people.length) return 'Need at least 1 person.';
    return null;
  };
  const goToStep = (step: number) => {
    if (step > state.step) {
      const error = validateCurrentStep();
      if (error) { Alert.alert('A quick check', error); return; }
      if (step === 4 && !isFullyAssigned(state.items, state.assignments)) {
        Alert.alert('Items left to assign', 'Assign every item before viewing the split.');
        return;
      }
    }
    if (step !== state.step) setNavigationDirection(step > state.step ? 1 : -1);
    hapticMedium();
    dispatch({ type: 'SET_STEP', payload: step });
  };
  const nextStep = () => {
    const error = validateCurrentStep();
    if (error) { Alert.alert('A quick check', error); return; }
    setNavigationDirection(1);
    hapticMedium();
    if (state.step === 3 && !isFullyAssigned(state.items, state.assignments)) {
      dispatch({ type: 'SET_CURRENT_ASSIGN_PERSON', payload: (state.currentAssignPerson + 1) % state.people.length });
      return;
    }
    dispatch({ type: 'SET_STEP', payload: Math.min(4, state.step + 1) });
  };
  const prevStep = () => {
    setNavigationDirection(-1);
    hapticMedium();
    if (state.step === 3 && state.currentAssignPerson > 0) {
      dispatch({ type: 'SET_CURRENT_ASSIGN_PERSON', payload: state.currentAssignPerson - 1 });
      return;
    }
    dispatch({ type: 'SET_STEP', payload: Math.max(1, state.step - 1) });
  };
  const nextLabel = state.step === 1 ? 'Next: People →'
    : state.step === 2 ? 'Next: Assign →'
      : isFullyAssigned(state.items, state.assignments) ? 'Next: Summary →'
        : `Next: ${state.people[(state.currentAssignPerson + 1) % (state.people.length || 1)]?.name || 'Next person'} →`;
  swipeActionRef.current = direction => {
    if (direction > 0 && state.step < 4) nextStep();
    if (direction < 0 && state.step > 1) prevStep();
  };
  const pageSwipeResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponderCapture: (_event, gesture) => {
      const horizontalDistance = Math.abs(gesture.dx);
      return !ignorePageSwipeRef.current
        && horizontalDistance > 16
        && horizontalDistance > Math.abs(gesture.dy) * 1.45;
    },
    onPanResponderRelease: (_event, gesture) => {
      const distance = Math.abs(gesture.dx);
      const crossedThreshold = distance > 72 || (distance > 34 && Math.abs(gesture.vx) > 0.65);
      if (crossedThreshold) swipeActionRef.current(gesture.dx < 0 ? 1 : -1);
    },
  }), []);
  const renderScreen = () => {
    switch (state.step) {
      case 1: return <ItemsScreen />;
      case 2: return <PeopleScreen />;
      case 3: return <AssignScreen onPersonNavTouchStart={() => { ignorePageSwipeRef.current = true; }} />;
      default: return <SummaryScreen />;
    }
  };
  const screenKey = state.step === 3 ? `${state.step}-${state.currentAssignPerson}` : `${state.step}`;
  const enterAnimation = reduceMotion
    ? undefined
    : (navigationDirection > 0 ? SlideInRight : SlideInLeft).duration(230).easing(Easing.out(Easing.cubic));
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Header currentStep={state.step} onStepPress={goToStep} canAccessStep={step => step <= state.step + 1} />
      <View
        style={styles.content}
        {...pageSwipeResponder.panHandlers}
        onTouchStartCapture={() => { ignorePageSwipeRef.current = false; }}
      >
        <Animated.View
          key={screenKey}
          entering={enterAnimation}
          exiting={reduceMotion ? undefined : FadeOut.duration(110)}
          style={styles.screenFrame}
        >
          {renderScreen()}
        </Animated.View>
      </View>
      <Navigation showBack={state.step > 1} showNext={state.step < 4} nextLabel={nextLabel} onBack={prevStep} onNext={nextStep} />
    </SafeAreaView>
  );
};

export const AppNavigator: React.FC = () => <AppProvider><AppContent /></AppProvider>;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { flex: 1, overflow: 'hidden' },
  screenFrame: { ...StyleSheet.absoluteFill, backgroundColor: COLORS.bg },
});
