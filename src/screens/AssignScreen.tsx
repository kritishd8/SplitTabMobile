import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { 
  getRemainingQty, 
  getPersonSubtotal, 
  getPersonTotal,
  getAssignedQtyForPerson,
  getTotalAssignedQty,
  isFullyAssigned,
  getAssignmentProgress,
  formatCurrency
} from '../utils/calculations';
import { getInitials } from '../utils/helpers';

interface AssignScreenProps {
  onPersonNavTouchStart?: () => void;
}

export const AssignScreen: React.FC<AssignScreenProps> = ({ onPersonNavTouchStart }) => {
  const { state, dispatch } = useApp();
  const { width: screenWidth } = useWindowDimensions();
  const compactLayout = screenWidth < 520;
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [tempValue, setTempValue] = useState<string>('');

  const progress = getAssignmentProgress(state.items, state.assignments);
  const currentPerson = state.people[state.currentAssignPerson];

  const setAssignment = (personId: string, itemId: string, quantity: number) => {
    dispatch({ type: 'SET_ASSIGNMENT', payload: { personId, itemId, quantity } });
  };

  const splitItemEqually = (itemId: string) => {
    const item = state.items.find(entry => entry.id === itemId);
    if (!item || !state.people.length) return;
    const total = Math.round(item.quantity * 100) / 100;
    const share = Math.floor((total / state.people.length) * 100) / 100;
    state.people.forEach((person, index) => {
      const quantity = index === state.people.length - 1
        ? Math.round((total - share * (state.people.length - 1)) * 100) / 100
        : share;
      setAssignment(person.id, itemId, quantity);
    });
    hapticMedium();
  };

  const selectPerson = (index: number) => {
    hapticSelection();
    dispatch({ type: 'SET_CURRENT_ASSIGN_PERSON', payload: index });
  };

  const adjustAssignment = (itemId: string, delta: number) => {
    if (!currentPerson) return;
    
    hapticLight();
    const currentQty = getAssignedQtyForPerson(currentPerson.id, itemId, state.assignments);
    const remaining = getRemainingQty(itemId, state.items, state.assignments);
    const maxQty = remaining + currentQty;
    const newQty = Math.max(0, Math.min(currentQty + delta, maxQty));
    
    setAssignment(currentPerson.id, itemId, newQty);
  };

  const startEditingQuantity = (itemId: string) => {
    const currentQty = getAssignedQtyForPerson(currentPerson.id, itemId, state.assignments);
    setEditingItemId(itemId);
    setTempValue(currentQty.toString());
  };

  const finishEditingQuantity = () => {
    if (!editingItemId || !currentPerson) return;
    
    const newValue = parseFloat(tempValue);
    const item = state.items.find(i => i.id === editingItemId);
    if (!item) return;
    
    const remaining = getRemainingQty(editingItemId, state.items, state.assignments);
    const maxQty = remaining + getAssignedQtyForPerson(currentPerson.id, editingItemId, state.assignments);
    const finalQty = Math.max(0, Math.min(newValue, maxQty));
    
    setAssignment(currentPerson.id, editingItemId, finalQty);
    setEditingItemId(null);
    setTempValue('');
  };

  const cancelEditing = () => {
    setEditingItemId(null);
    setTempValue('');
  };

  // Removed auto-advance logic - users should be able to switch between people freely

  if (!currentPerson) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Step 3 of 4</Text>
          <Text style={styles.title}>Who had what?</Text>
        </View>
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>👥</Text>
          <Text style={styles.emptyText}>Go back and add people first.</Text>
        </View>
      </ScrollView>
    );
  }

  const personSubtotal = getPersonSubtotal(currentPerson.id, state.items, state.assignments);
  const personTotal = getPersonTotal(currentPerson.id, state.items, state.assignments, state.charges);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Step 3 of 4</Text>
        <Text style={styles.title}>Who had what?</Text>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressLabel}>
          <Text style={styles.progressText}>Items assigned</Text>
          <Text style={styles.progressText}>{progress}%</Text>
        </View>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
      </View>

      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        style={styles.personNav}
        contentContainerStyle={styles.personNavContent}
        onTouchStart={onPersonNavTouchStart}
      >
        {state.people.map((person, index) => (
          <TouchableOpacity
            key={person.id}
            style={[
              styles.personPill,
              index === state.currentAssignPerson && styles.personPillActive,
              (state.assignments[person.id] || []).length > 0 && styles.personPillHasItems
            ]}
            onPress={() => selectPerson(index)}
          >
            <Text style={[
              styles.personPillText,
              index === state.currentAssignPerson && styles.personPillTextActive
            ]}>
              {person.name}{(state.assignments[person.id] || []).length > 0 ? ` (${(state.assignments[person.id] || []).length})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.personHeader}>
        <View style={styles.personAvatar}>
          <Text style={styles.personAvatarText}>{getInitials(currentPerson.name)}</Text>
        </View>
        <View style={styles.personInfo}>
          <Text style={styles.personSub}>What did</Text>
          <Text style={styles.personName}>{currentPerson.name} have?</Text>
        </View>
      </View>

      {state.items.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🧾</Text>
          <Text style={styles.emptyText}>No items on the bill yet.</Text>
        </View>
      ) : (
        <View style={styles.itemsContainer}>
          {state.items.map(item => {
            const currentQty = getAssignedQtyForPerson(currentPerson.id, item.id, state.assignments);
            const remaining = getRemainingQty(item.id, state.items, state.assignments);
            const maxQty = remaining + currentQty;
            const isAssigned = currentQty > 0;

            return (
              <View key={item.id} style={[styles.itemCard, compactLayout && styles.itemCardCompact, isAssigned && styles.itemCardAssigned]}>
                <View style={styles.itemLeft}>
                  <Text style={styles.itemName}>{item.name || 'Unnamed item'}</Text>
                  <Text style={styles.itemRemaining}>
                    {maxQty > 0 ? `${formatCurrency(maxQty)} available` : 'None left'}
                    {' · '}
                    <Text style={styles.itemPrice}>@{formatCurrency(item.unitPrice)} each</Text>
                  </Text>
                </View>
                <View style={[styles.assignmentActions, compactLayout && styles.assignmentActionsCompact]}>
                  <View style={styles.qtyControl}>
                  <TouchableOpacity
                    style={[styles.qtyButton, currentQty <= 0 && styles.qtyButtonDisabled]}
                    onPress={() => adjustAssignment(item.id, -0.5)}
                    disabled={currentQty <= 0}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove half a ${item.name || 'item'} from ${currentPerson.name}`}
                  >
                    <Text style={[styles.qtyButtonText, currentQty <= 0 && styles.qtyButtonTextDisabled]}>−</Text>
                  </TouchableOpacity>
                  {editingItemId === item.id ? (
                    <TextInput
                      style={styles.qtyInput}
                      value={tempValue}
                      onChangeText={setTempValue}
                      onBlur={finishEditingQuantity}
                      onSubmitEditing={finishEditingQuantity}
                      keyboardType="numeric"
                      autoFocus
                      selectTextOnFocus
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.qtyValueButton}
                      onPress={() => startEditingQuantity(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${item.name || 'item'} quantity for ${currentPerson.name}`}
                    >
                      <Text style={styles.qtyValue}>
                        {currentQty % 1 === 0 ? currentQty : formatCurrency(currentQty)}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.qtyButton, maxQty <= currentQty && styles.qtyButtonDisabled]}
                    onPress={() => adjustAssignment(item.id, 0.5)}
                    disabled={maxQty <= currentQty}
                    accessibilityRole="button"
                    accessibilityLabel={`Add half a ${item.name || 'item'} to ${currentPerson.name}`}
                  >
                    <Text style={[styles.qtyButtonText, maxQty <= currentQty && styles.qtyButtonTextDisabled]}>＋</Text>
                  </TouchableOpacity>
                  </View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Split ${item.name || 'item'} equally`} style={styles.splitButton} onPress={() => splitItemEqually(item.id)}>
                    <Text style={styles.splitButtonText}>/</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {personSubtotal > 0 && (
        <View style={styles.personSummary}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{currentPerson.name}'s subtotal</Text>
            <Text style={styles.summaryValue}>{formatCurrency(personSubtotal)}</Text>
          </View>
          <View style={[styles.summaryRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>inc. taxes/fees</Text>
            <Text style={styles.totalValue}>{formatCurrency(personTotal)}</Text>
          </View>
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
  progressSection: {
    marginBottom: 20,
  },
  progressLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY.regular,
  },
  progressBar: {
    height: 3,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 2,
  },
  personNav: {
    marginBottom: 20,
  },
  personNavContent: {
    paddingRight: SIZES.padding,
  },
  personPill: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 22,
    borderRadius: 20,
    borderColor: COLORS.border,
    borderWidth: 1,
    marginRight: 8,
    backgroundColor: 'transparent',
  },
  personPillHasItems: {
    borderColor: COLORS.textDim,
  },
  personPillActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  personPillText: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY.regular,
  },
  personPillTextActive: {
    color: COLORS.bg,
    fontFamily: FONT_FAMILY.medium,
  },
  personHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 24,
  },
  personAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surface2,
    borderColor: COLORS.accent,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personAvatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.xl,
    fontWeight: '700',
    color: COLORS.accent,
  },
  personInfo: {
    flex: 1,
  },
  personSub: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY.regular,
  },
  personName: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.xl,
    fontWeight: '700',
    color: COLORS.text,
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
    color: COLORS.textDim,
  },
  emptyIcon: {
    fontSize: FONT_SIZES.xl5,
    marginBottom: 10,
    opacity: 0.4,
  },
  emptyText: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textDim,
    fontFamily: FONT_FAMILY.regular,
  },
  itemsContainer: {
    marginBottom: 20,
  },
  itemCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radius,
    padding: SIZES.paddingSm,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  itemCardCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 14,
  },
  itemCardAssigned: {
    borderColor: COLORS.accent,
  },
  itemLeft: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontSize: FONT_SIZES.base,
    fontWeight: '500',
    color: COLORS.text,
    fontFamily: FONT_FAMILY.medium,
  },
  itemRemaining: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: 2,
    fontFamily: FONT_FAMILY.regular,
  },
  itemPrice: {
    color: COLORS.textMuted,
  },
  qtyControl: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface2,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radiusSm,
    minHeight: 52,
    overflow: 'hidden',
  },
  assignmentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  assignmentActionsCompact: {
    width: '100%',
  },
  qtyButton: {
    backgroundColor: 'transparent',
    minWidth: 52,
    minHeight: 52,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyButtonDisabled: {
    opacity: 0.5,
  },
  qtyButtonText: {
    color: COLORS.text,
    fontSize: FONT_SIZES.xl2,
    fontFamily: FONT_FAMILY.regular,
  },
  qtyButtonTextDisabled: {
    color: COLORS.textDim,
  },
  splitButton: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusSm,
  },
  splitButtonText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.lg,
    fontFamily: FONT_FAMILY.medium,
  },
  qtyValue: {
    minWidth: 48,
    textAlign: 'center',
    fontWeight: '500',
    fontSize: FONT_SIZES.base,
    color: COLORS.accent,
    fontFamily: FONT_FAMILY.medium,
  },
  qtyValueButton: {
    minWidth: 56,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyInput: {
    minWidth: 64,
    minHeight: 48,
    textAlign: 'center',
    fontWeight: '500',
    fontSize: FONT_SIZES.base,
    color: COLORS.accent,
    fontFamily: FONT_FAMILY.medium,
    backgroundColor: COLORS.surface2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: SIZES.radiusSm,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  personSummary: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radius,
    padding: SIZES.paddingSm,
    marginTop: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  totalRow: {
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    marginTop: 8,
    paddingTop: 10,
  },
  summaryLabel: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY.regular,
  },
  summaryValue: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY.regular,
  },
  totalLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.lg,
    color: COLORS.text,
  },
  totalValue: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.lg,
    color: COLORS.text,
  },
});
