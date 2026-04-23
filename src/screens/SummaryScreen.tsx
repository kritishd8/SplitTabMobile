import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Share,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { Button } from '../components/Button';
import { Dropdown } from '../components/Dropdown';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';
import { 
  getPersonSubtotal, 
  getPersonTotal,
  getBillTotal,
  isFullyAssigned,
  getRemainingQty,
  formatCurrency
} from '../utils/calculations';
import { getInitials } from '../utils/helpers';
import { showSuccessToast, showErrorToast } from '../utils/toast';
import { hapticLight, hapticMedium, hapticSuccess, hapticError } from '../utils/haptics';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import { captureRef } from 'react-native-view-shot';

export const SummaryScreen: React.FC = () => {
  const { state, dispatch } = useApp();
  const [showPayerSection, setShowPayerSection] = useState(state.payer !== null);
  const receiptRef = React.useRef<View>(null);

  const unassignedItems = state.items.filter(i => getRemainingQty(i.id, state.items, state.assignments) > 0.001);
  
  const grandTotal = getBillTotal(state.items, state.charges);
  const splitTotal = state.people.reduce((sum, person) => 
    sum + getPersonTotal(person.id, state.items, state.assignments, state.charges), 0
  );

  const copySummary = async () => {
    const lines = [`SplitTab Summary`, `${'─'.repeat(24)}`];
    state.people.forEach(person => {
      const total = getPersonTotal(person.id, state.items, state.assignments, state.charges);
      lines.push(`${person.name}: ${formatCurrency(total)}`);
    });
    lines.push(`${'─'.repeat(24)}`);
    lines.push(`Total: ${formatCurrency(splitTotal)}`);

    try {
      hapticLight();
      await Clipboard.setStringAsync(lines.join('\n'));
      showSuccessToast('Summary copied to clipboard!');
    } catch (error) {
      hapticError();
      showErrorToast('Failed to copy summary');
    }
  };

  const saveReceipt = async () => {
    try {
      hapticMedium();
      console.log('Starting receipt capture...');
      
      if (!receiptRef.current) {
        console.error('receiptRef.current is null');
        hapticError();
        showErrorToast('Failed to capture receipt');
        return;
      }

      console.log('Capturing view...');

      // Capture the receipt as an image
      const uri = await captureRef(receiptRef.current, {
        format: 'png',
        quality: 0.8,
        result: 'tmpfile',
      });

      console.log('Captured URI:', uri);

      // Share the image
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share SplitTab Receipt',
        });
        hapticSuccess();
        showSuccessToast('Receipt saved successfully!');
      } else {
        hapticSuccess();
        showSuccessToast('Receipt saved! Check your downloads folder.');
      }
    } catch (error) {
      console.error('Failed to save receipt:', error);
      hapticError();
      showErrorToast('Failed to save receipt');
    }
  };

  const generateTextReceipt = (): string => {
    const date = new Date().toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });

    let receipt = `SplitTab - Bill Split Summary\n`;
    receipt += `${date}\n`;
    receipt += `${'─'.repeat(40)}\n\n`;

    state.people.forEach(person => {
      const assigns = state.assignments[person.id] || [];
      const sub = getPersonSubtotal(person.id, state.items, state.assignments);
      const total = getPersonTotal(person.id, state.items, state.assignments, state.charges);
      const vatAmt = sub * (state.charges.vatPercent || 0) / 100;
      const svcAmt = sub * (state.charges.servicePercent || 0) / 100;

      receipt += `${person.name}: ${formatCurrency(total)}\n`;
      
      if (assigns.length > 0) {
        assigns.forEach(a => {
          const item = state.items.find(i => i.id === a.itemId);
          if (item) {
            const lineTotal = (item.unitPrice || 0) * (a.quantity || 0);
            receipt += `  ${item.name} × ${a.quantity % 1 === 0 ? a.quantity : formatCurrency(a.quantity)} = ${formatCurrency(lineTotal)}\n`;
          }
        });
      } else {
        receipt += `  Nothing assigned\n`;
      }

      if (vatAmt > 0 || svcAmt > 0) {
        if (vatAmt > 0) receipt += `  VAT (${state.charges.vatPercent}%): ${formatCurrency(vatAmt)}\n`;
        if (svcAmt > 0) receipt += `  Service (${state.charges.servicePercent}%): ${formatCurrency(svcAmt)}\n`;
      }
      receipt += '\n';
    });

    receipt += `${'─'.repeat(40)}\n`;
    receipt += `Grand Total: ${formatCurrency(splitTotal)}\n`;

    if (state.payer !== null) {
      const payer = state.people.find(p => p.id === state.payer);
      if (payer) {
        const others = state.people.filter(p => p.id !== state.payer);
        if (others.length > 0) {
          receipt += `\nSettlement (${payer.name} paid):\n`;
          others.forEach(p => {
            const owes = getPersonTotal(p.id, state.items, state.assignments, state.charges);
            receipt += `  ${p.name} owes ${payer.name}: ${formatCurrency(owes)}\n`;
          });
        }
      }
    }

    receipt += `\nGenerated with SplitTab\n`;
    receipt += `kritishdhakal.com.np/SplitTab`;

    return receipt;
  };

  const togglePayerSection = () => {
    hapticMedium();
    const newState = !showPayerSection;
    setShowPayerSection(newState);
    
    if (newState && state.payer === null) {
      dispatch({ type: 'SET_PAYER', payload: state.people[0]?.id || null });
    } else if (!newState) {
      dispatch({ type: 'SET_PAYER', payload: null });
    }
  };

  const resetApp = () => {
    hapticError();
    dispatch({ type: 'RESET_STATE' });
    showSuccessToast('App reset successfully!');
  };

  const buildPersonReceipt = (person: any) => {
    const assigns = state.assignments[person.id] || [];
    const sub = getPersonSubtotal(person.id, state.items, state.assignments);
    const total = getPersonTotal(person.id, state.items, state.assignments, state.charges);
    const vatAmt = sub * (state.charges.vatPercent || 0) / 100;
    const svcAmt = sub * (state.charges.servicePercent || 0) / 100;

    return (
      <View key={person.id} style={styles.receipt}>
        <View style={styles.receiptHeader}>
          <View style={styles.receiptPerson}>
            <View style={styles.receiptAvatar}>
              <Text style={styles.receiptAvatarText}>{getInitials(person.name)}</Text>
            </View>
            <Text style={styles.receiptName}>{person.name}</Text>
          </View>
          <Text style={styles.receiptTotal}>{formatCurrency(total)}</Text>
        </View>
        <View style={styles.receiptBody}>
          {assigns.length === 0 ? (
            <View style={styles.receiptLine}>
              <Text style={[styles.itemName, styles.emptyItem]}>Nothing assigned</Text>
              <Text style={styles.itemPrice}>—</Text>
            </View>
          ) : (
            assigns.map((a, index) => {
              const item = state.items.find(i => i.id === a.itemId);
              if (!item) return null;
              const lineTotal = (item.unitPrice || 0) * (a.quantity || 0);
              return (
                <View key={index} style={styles.receiptLine}>
                  <Text style={styles.itemName}>
                    {item.name} × {a.quantity % 1 === 0 ? a.quantity : formatCurrency(a.quantity)}
                  </Text>
                  <Text style={styles.itemPrice}>{formatCurrency(lineTotal)}</Text>
                </View>
              );
            })
          )}
          {vatAmt > 0 && (
            <View style={[styles.receiptLine, styles.subLine]}>
              <Text style={styles.subItemName}>VAT ({state.charges.vatPercent}%)</Text>
              <Text style={styles.subItemPrice}>{formatCurrency(vatAmt)}</Text>
            </View>
          )}
          {svcAmt > 0 && (
            <View style={[styles.receiptLine, styles.subLine]}>
              <Text style={styles.subItemName}>Service ({state.charges.servicePercent}%)</Text>
              <Text style={styles.subItemPrice}>{formatCurrency(svcAmt)}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Step 4 of 4</Text>
        <Text style={styles.title}>The split.</Text>
      </View>

      {unassignedItems.length > 0 && (
        <View style={styles.warnBanner}>
          <Text style={styles.warnText}>
            ⚠️ Some items aren't fully assigned: {unassignedItems.map(i => 
              `${i.name} (${formatCurrency(getRemainingQty(i.id, state.items, state.assignments))} left)`
            ).join(', ')}
          </Text>
        </View>
      )}

      <View ref={receiptRef} collapsable={false} style={styles.receiptsContainer}>
        {state.people.map(person => buildPersonReceipt(person))}
        
        <View style={styles.grandTotal}>
          <View>
            <Text style={styles.grandTotalLabel}>Grand Total</Text>
            <Text style={styles.billTotal}>Bill: {formatCurrency(grandTotal)}</Text>
          </View>
          <Text style={styles.grandTotalAmount}>{formatCurrency(splitTotal)}</Text>
        </View>

        <View style={styles.payerSection}>
          <TouchableOpacity
            style={styles.payerToggle}
            onPress={togglePayerSection}
          >
            <View style={[styles.toggleSwitch, showPayerSection && styles.toggleSwitchOn]}>
              <View style={[styles.toggleKnob, showPayerSection && styles.toggleKnobOn]} />
            </View>
            <Text style={styles.toggleText}>Who paid the bill?</Text>
          </TouchableOpacity>

          {showPayerSection && (
            <View style={styles.payerContent}>
              <Dropdown
                options={state.people.map(person => ({
                  value: person.id,
                  label: person.name
                }))}
                selectedValue={state.payer || undefined}
                onSelect={(value) => dispatch({ type: 'SET_PAYER', payload: value })}
                placeholder="Select who paid the bill"
                style={styles.payerDropdown}
              />

              {state.payer && <SettlementSection />}
            </View>
          )}
        </View>
      </View>

      <View style={styles.actionSection}>
        <Button
          title="📋 Copy Summary"
          onPress={copySummary}
          variant="secondary"
          style={styles.fullWidthButton}
        />
        
        <Button
          title="📷 Save Receipt"
          onPress={saveReceipt}
          variant="secondary"
          style={styles.fullWidthButton}
        />
        
        <Button
          title="Start over"
          onPress={resetApp}
          variant="danger"
          style={styles.fullWidthButton}
        />
      </View>
    </ScrollView>
  );
};

const SettlementSection: React.FC = () => {
  const { state } = useApp();
  
  const payer = state.people.find(p => p.id === state.payer);
  if (!payer) return null;

  const others = state.people.filter(p => p.id !== state.payer);
  if (others.length === 0) {
    return (
      <View style={styles.settlement}>
        <Text style={styles.settlementTitle}>Settlement</Text>
        <Text style={styles.settlementRow}>Only one person — nothing to settle.</Text>
      </View>
    );
  }

  return (
    <View style={styles.settlement}>
      <Text style={styles.settlementTitle}>Settlement</Text>
      {others.map(person => {
        const owes = getPersonTotal(person.id, state.items, state.assignments, state.charges);
        return (
          <View key={person.id} style={styles.settlementRow}>
            <Text style={styles.settlementText}>
              <Text style={styles.settlementName}>{person.name}</Text> owes{' '}
              <Text style={styles.settlementName}>{payer.name}</Text> →{' '}
              <Text style={styles.settlementAmount}>{formatCurrency(owes)}</Text>
            </Text>
          </View>
        );
      })}
    </View>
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
  warnBanner: {
    backgroundColor: 'rgba(255, 85, 85, 0.1)',
    borderColor: 'rgba(255, 85, 85, 0.3)',
    borderWidth: 1,
    borderRadius: SIZES.radiusSm,
    padding: SIZES.paddingXs,
    marginBottom: 14,
  },
  warnText: {
    fontSize: FONT_SIZES.sm,
    color: '#ff8888',
    fontFamily: FONT_FAMILY.regular,
  },
  receiptsContainer: {
    marginBottom: 14,
  },
  receipt: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radius,
    overflow: 'hidden',
    marginBottom: 14,
  },
  receiptHeader: {
    backgroundColor: COLORS.surface2,
    padding: SIZES.paddingSm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomColor: COLORS.border,
    borderBottomWidth: 1,
  },
  receiptPerson: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  receiptAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptAvatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    fontSize: FONT_SIZES.sm,
    color: COLORS.bg,
  },
  receiptName: {
    fontWeight: '500',
    fontSize: FONT_SIZES.base,
    color: COLORS.text,
    fontFamily: FONT_FAMILY.medium,
  },
  receiptTotal: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.xl,
    fontWeight: '700',
    color: COLORS.accent,
  },
  receiptBody: {
    padding: SIZES.paddingXs,
  },
  receiptLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomColor: COLORS.surface2,
    borderBottomWidth: 1,
  },
  itemName: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    fontFamily: FONT_FAMILY.regular,
  },
  itemPrice: {
    color: COLORS.text,
    fontSize: FONT_SIZES.sm,
    fontFamily: FONT_FAMILY.regular,
  },
  emptyItem: {
    color: COLORS.textDim,
    fontStyle: 'italic',
  },
  subLine: {
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    marginTop: 4,
    paddingTop: 8,
  },
  subItemName: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.xs,
    fontFamily: FONT_FAMILY.regular,
  },
  subItemPrice: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.xs,
    fontFamily: FONT_FAMILY.regular,
  },
  grandTotal: {
    backgroundColor: COLORS.accent,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  grandTotalLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.sm,
    fontWeight: '600',
    opacity: 0.7,
    color: COLORS.bg,
  },
  billTotal: {
    fontSize: FONT_SIZES.xs,
    opacity: 0.6,
    marginTop: 2,
    color: COLORS.bg,
    fontFamily: FONT_FAMILY.regular,
  },
  grandTotalAmount: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FONT_SIZES.xl2,
    fontWeight: '800',
    color: COLORS.bg,
  },
  payerSection: {
    marginTop: 20,
  },
  payerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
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
  payerContent: {
    marginTop: 10,
  },
  payerSelect: {
    backgroundColor: COLORS.surface2,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radiusSm,
    padding: SIZES.paddingXs,
  },
  payerSelectLabel: {
    color: COLORS.text,
    fontSize: FONT_SIZES.base,
    fontFamily: FONT_FAMILY.regular,
  },
  settlement: {
    marginTop: 20,
  },
  settlementTitle: {
    fontSize: FONT_SIZES.xs,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: COLORS.textMuted,
    marginBottom: 12,
    fontFamily: FONT_FAMILY.medium,
  },
  settlementRow: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: SIZES.radiusSm,
    padding: SIZES.paddingXs,
    marginBottom: 8,
    fontSize: FONT_SIZES.sm,
  },
  settlementText: {
    fontSize: FONT_SIZES.sm,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.text,
  },
  settlementName: {
    color: COLORS.accent,
    fontFamily: FONT_FAMILY.medium,
  },
  settlementAmount: {
    color: COLORS.accent,
    fontFamily: FONT_FAMILY.bold,
  },
  actionSection: {
    marginTop: 20,
  },
  resetButton: {
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  payerDropdown: {
    marginBottom: 16,
  },
  fullWidthButton: {
    marginBottom: 12,
  },
});
