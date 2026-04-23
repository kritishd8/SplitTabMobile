import React, { useState } from 'react';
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
import { getBillSubtotal, formatCurrency } from '../utils/calculations';
import { hapticLight, hapticMedium } from '../utils/haptics';

export const ItemsScreen: React.FC = () => {
  const { state, dispatch } = useApp();

  const addItem = () => {
    hapticLight();
    dispatch({
      type: 'ADD_ITEM',
      payload: { name: '', quantity: 1, unitPrice: 0 }
    });
  };

  const updateItem = (id: string, updates: any) => {
    dispatch({ type: 'UPDATE_ITEM', payload: { id, updates } });
  };

  const removeItem = (id: string) => {
    dispatch({ type: 'REMOVE_ITEM', payload: id });
  };

  const updateCharges = (updates: any) => {
    dispatch({ type: 'UPDATE_CHARGES', payload: updates });
  };

  const subtotal = getBillSubtotal(state.items);
  const vat = state.charges.showCharges ? subtotal * (state.charges.vatPercent || 0) / 100 : 0;
  const service = state.charges.showCharges ? subtotal * (state.charges.servicePercent || 0) / 100 : 0;
  const total = subtotal + vat + service;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Step 1 of 4</Text>
        <Text style={styles.title}>What's on the bill?</Text>
      </View>

      <View style={styles.itemsContainer}>
        {state.items.map((item, index) => (
          <View key={item.id} style={styles.itemCard}>
            <View style={styles.itemHeader}>
              <Text style={styles.itemNumber}>ITEM {String(index + 1).padStart(2, '0')}</Text>
              <View style={styles.itemHeaderRight}>
                <Text style={styles.itemTotal}>{formatCurrency(item.quantity * item.unitPrice)}</Text>
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removeItem(item.id)}
                >
                  <Text style={styles.removeButtonText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputRow}>
              <Input
                placeholder="e.g. Chicken Momo"
                value={item.name}
                onChangeText={(text) => updateItem(item.id, { name: text || '' })}
                style={styles.nameInput}
              />
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                <Text style={styles.label}>Qty</Text>
                <Input
                  placeholder="1"
                  value={item.quantity?.toString()}
                  onChangeText={(text) => {
                  const value = text === '' ? '' : (parseFloat(text) || 0);
                  updateItem(item.id, { quantity: value });
                }}
                  keyboardType="numeric"
                  style={styles.smallInput}
                />
              </View>
              <View style={styles.inputColumn}>
                <Text style={styles.label}>Unit price</Text>
                <Input
                  placeholder="0.00"
                  value={item.unitPrice?.toString()}
                  onChangeText={(text) => {
                  const value = text === '' ? '' : (parseFloat(text) || 0);
                  updateItem(item.id, { unitPrice: value });
                }}
                  keyboardType="numeric"
                  style={styles.smallInput}
                />
              </View>
            </View>
          </View>
        ))}

        <Button
          title="+ Add item"
          onPress={addItem}
          variant="ghost"
          style={styles.addButton}
        />
      </View>

      <View style={styles.chargesSection}>
        <TouchableOpacity
          style={styles.chargesToggle}
          onPress={() => {
            hapticMedium();
            const newShowCharges = !state.charges.showCharges;
            updateCharges({ showCharges: newShowCharges });
          }}
        >
          <View style={[styles.toggleSwitch, state.charges.showCharges && styles.toggleSwitchOn]}>
            <View style={[styles.toggleKnob, state.charges.showCharges && styles.toggleKnobOn]} />
          </View>
          <Text style={styles.toggleText}>Add VAT / Service charge?</Text>
        </TouchableOpacity>

        {state.charges.showCharges && (
          <View style={styles.chargesFields}>
            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                <Text style={styles.label}>VAT %</Text>
                <Input
                  placeholder="0"
                  value={state.charges.vatPercent?.toString()}
                  onChangeText={(text) => {
                  const value = text === '' ? '' : (parseFloat(text) || 0);
                  updateCharges({ vatPercent: value });
                }}
                  keyboardType="numeric"
                  style={styles.smallInput}
                />
              </View>
              <View style={styles.inputColumn}>
                <Text style={styles.label}>Service %</Text>
                <Input
                  placeholder="0"
                  value={state.charges.servicePercent?.toString()}
                  onChangeText={(text) => {
                  const value = text === '' ? '' : (parseFloat(text) || 0);
                  updateCharges({ servicePercent: value });
                }}
                  keyboardType="numeric"
                  style={styles.smallInput}
                />
              </View>
            </View>
          </View>
        )}
      </View>

      {state.items.length > 0 && (
        <View style={styles.billSummary}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotal</Text>
            <Text style={styles.summaryValue}>{formatCurrency(subtotal)}</Text>
          </View>
          {vat > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>VAT ({state.charges.vatPercent}%)</Text>
              <Text style={styles.summaryValue}>{formatCurrency(vat)}</Text>
            </View>
          )}
          {service > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Service ({state.charges.servicePercent}%)</Text>
              <Text style={styles.summaryValue}>{formatCurrency(service)}</Text>
            </View>
          )}
          <View style={[styles.summaryRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Bill Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(total)}</Text>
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
    lineHeight: 28,
    color: COLORS.text,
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
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemNumber: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.accent,
    letterSpacing: 1,
    fontFamily: FONT_FAMILY.medium,
  },
  itemHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemTotal: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.lg,
    color: COLORS.accent,
  },
  removeButton: {
    backgroundColor: 'transparent',
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 6,
    padding: 4,
    paddingHorizontal: 8,
  },
  removeButtonText: {
    color: COLORS.textDim,
    fontSize: FONT_SIZES.xs,
    fontFamily: FONT_FAMILY.regular,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  inputColumn: {
    flex: 1,
  },
  nameInput: {
    flex: 1,
  },
  smallInput: {
    flex: 1,
  },
  label: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    marginBottom: 5,
    letterSpacing: 0.5,
    fontFamily: FONT_FAMILY.regular,
  },
  addButton: {
    marginTop: 4,
  },
  chargesSection: {
    marginBottom: 20,
  },
  chargesToggle: {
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
  chargesFields: {
    marginTop: 10,
  },
  billSummary: {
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
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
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
