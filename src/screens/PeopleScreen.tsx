import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';
import { hapticLight, hapticMedium } from '../utils/haptics';

export const PeopleScreen: React.FC = () => {
  const { state, dispatch } = useApp();

  const adjustPeople = (delta: number) => {
    hapticLight();
    const current = state.people.length;
    if (delta < 0 && current <= 1) return;
    const newCount = Math.max(1, current + delta);
    const apply = () => dispatch({ type: 'ADJUST_PEOPLE', payload: delta });
    if (newCount < current) {
      const removed = state.people.slice(newCount);
      const hasAssign = removed.some(person => (state.assignments[person.id] || []).length > 0);
      if (hasAssign) {
        Alert.alert('Remove this person?', 'Their assigned items will become available again.', [
          { text: 'Keep person', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: apply },
        ]);
        return;
      }
    }
    apply();
  };

  const updatePersonName = (id: string, name: string) => {
    dispatch({ type: 'UPDATE_PERSON_NAME', payload: { id, name: name || '' } });
  };

  const toggleNameMode = () => {
    dispatch({ type: 'TOGGLE_NAME_MODE' });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Step 2 of 4</Text>
        <Text style={styles.title}>How many people are splitting?</Text>
      </View>

      <View style={styles.countRow}>
        <View style={styles.countControl}>
          <TouchableOpacity
            style={styles.countButton}
            onPress={() => adjustPeople(-1)}
          >
            <Text style={styles.countButtonText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.countValue}>{state.people.length}</Text>
          <TouchableOpacity
            style={styles.countButton}
            onPress={() => adjustPeople(1)}
          >
            <Text style={styles.countButtonText}>＋</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.countLabel}>people</Text>
      </View>

      <TouchableOpacity
        style={styles.nameToggle}
        onPress={toggleNameMode}
      >
        <View style={[styles.toggleSwitch, state.nameMode && styles.toggleSwitchOn]}>
          <View style={[styles.toggleKnob, state.nameMode && styles.toggleKnobOn]} />
        </View>
        <Text style={styles.toggleText}>Name them?</Text>
      </TouchableOpacity>

      {state.nameMode && (
        <View style={styles.nameList}>
          {state.people.map((person, index) => (
            <View key={person.id} style={styles.nameItem}>
              <View style={styles.nameBadge}>
                <Text style={styles.nameBadgeText}>{index + 1}</Text>
              </View>
              <Input
                placeholder={`Person ${index + 1}`}
                value={person.name.startsWith('Person') ? '' : person.name}
                onChangeText={(text) => updatePersonName(person.id, text)}
                style={styles.nameInput}
              />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    padding: SIZES.padding,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 28,
  },
  eyebrow: {
    fontSize: FONT_SIZES.xs,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: COLORS.accent,
    marginBottom: 8,
    fontFamily: FONT_FAMILY.medium,
  },
  title: {
    fontSize: FONT_SIZES.xl3,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    lineHeight: 34,
    color: COLORS.text,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 20,
  },
  countControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface2,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radiusSm,
    overflow: 'hidden',
  },
  countButton: {
    backgroundColor: 'transparent',
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countButtonText: {
    color: COLORS.text,
    fontSize: FONT_SIZES.xl2,
    fontFamily: FONT_FAMILY.regular,
  },
  countValue: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.xl2,
    fontWeight: '700',
    minWidth: 40,
    textAlign: 'center',
    color: COLORS.accent,
  },
  countLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.base,
    fontFamily: FONT_FAMILY.regular,
  },
  nameToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    paddingTop: 12,
    paddingBottom: 12,
  },
  toggleSwitch: {
    width: 48,
    height: 28,
    backgroundColor: COLORS.border,
    borderRadius: 14,
    position: 'relative',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  toggleSwitchOn: {
    backgroundColor: COLORS.accent,
  },
  toggleKnob: {
    position: 'absolute',
    width: 20,
    height: 20,
    backgroundColor: COLORS.text,
    borderRadius: 10,
    left: 4,
    top: 4,
  },
  toggleKnobOn: {
    left: 24,
    backgroundColor: COLORS.bg,
  },
  toggleText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    fontFamily: FONT_FAMILY.regular,
  },
  nameList: {
    marginTop: 16,
  },
  nameItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  nameBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surface2,
    borderColor: COLORS.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameBadgeText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.accent,
    fontFamily: FONT_FAMILY.medium,
  },
  nameInput: {
    flex: 1,
  },
});
