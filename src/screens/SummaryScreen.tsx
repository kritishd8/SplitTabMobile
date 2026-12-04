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
import { Dropdown } from '../components/Dropdown';
import { COLORS, SIZES, FONT_SIZES, FONT_FAMILY } from '../constants/theme';
import { 
  getPersonSubtotal, 
  getPersonTotal,
  getBillTotal,
  getRemainingQty,
  formatCurrency
} from '../utils/calculations';
import { getInitials } from '../utils/helpers';
import { showSuccessToast, showErrorToast } from '../utils/toast';
import { hapticLight, hapticMedium, hapticSuccess, hapticError } from '../utils/haptics';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';

export const SummaryScreen: React.FC = () => {
  const { state, dispatch } = useApp();
  const [showPayerSection, setShowPayerSection] = useState(state.payer !== null);
  const unassignedItems = state.items.filter(i => getRemainingQty(i.id, state.items, state.assignments) > 0.001);
  const billSubtotal = getBillTotal(state.items, { ...state.charges, showCharges: false });
  const feeForPerson = (personId: string, kind: 'vat' | 'service') => {
    if (!state.charges.showCharges || !billSubtotal) return 0;
    const personSub = getPersonSubtotal(personId, state.items, state.assignments);
    const value = Number(state.charges[`${kind}Percent`]) || 0;
    const totalFee = state.charges[`${kind}Mode`] === 'unit' ? value : billSubtotal * value / 100;
    return personSub / billSubtotal * totalFee;
  };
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
      const { html, height } = generateReceiptHtml();
      const { base64 } = await Print.printToFileAsync({
        html,
        width: 226,
        height,
        base64: true,
      });
      if (!base64) throw new Error('The PDF could not be created.');
      const receiptFile = new File(Paths.cache, `splittab-receipt-${Date.now()}.pdf`);
      receiptFile.create({ overwrite: true });
      await receiptFile.write(base64, { encoding: 'base64' });
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is unavailable');
      await Sharing.shareAsync(receiptFile.uri, { mimeType: 'application/pdf', dialogTitle: 'Share SplitTab PDF receipt', UTI: 'com.adobe.pdf' });
      hapticSuccess();
      showSuccessToast('PDF receipt ready to share.');
    } catch (error) {
      console.error('Failed to save receipt:', error);
      hapticError();
      showErrorToast('Could not share PDF receipt');
    }
  };

  const generateReceiptHtml = (): { html: string; height: number } => {
    const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const receiptDate = new Date().toLocaleString(undefined, {
      year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    const quantityLabel = (quantity: number) => quantity % 1 === 0 ? String(quantity) : String(Number(quantity.toFixed(2)));
    const itemRows = state.items.map(item => {
      const name = escapeHtml(item.name || 'Unnamed item');
      const quantity = Number(item.quantity) || 0;
      const unitPrice = Number(item.unitPrice) || 0;
      return `<div class="item"><div class="item-name">${name}</div><div class="item-detail"><span>${quantityLabel(quantity)} × ${formatCurrency(unitPrice)}</span><strong>${formatCurrency(quantity * unitPrice)}</strong></div></div>`;
    }).join('');
    const vatTotal = state.people.reduce((sum, person) => sum + feeForPerson(person.id, 'vat'), 0);
    const serviceTotal = state.people.reduce((sum, person) => sum + feeForPerson(person.id, 'service'), 0);
    const personSections = state.people.map(person => {
      const assignments = state.assignments[person.id] || [];
      const assignedRows = assignments.map(assignment => {
        const item = state.items.find(entry => entry.id === assignment.itemId);
        if (!item) return '';
        const name = escapeHtml(item.name || 'Unnamed item');
        const amount = (Number(item.unitPrice) || 0) * (Number(assignment.quantity) || 0);
        return `<div class="split-line"><span>${name} × ${quantityLabel(assignment.quantity)}</span><span>${formatCurrency(amount)}</span></div>`;
      }).join('');
      const total = getPersonTotal(person.id, state.items, state.assignments, state.charges);
      return `<section class="person"><div class="person-heading"><span>${escapeHtml(person.name)}</span><strong>${formatCurrency(total)}</strong></div>${assignedRows || '<div class="muted">No items assigned</div>'}<div class="person-total"><span>AMOUNT DUE</span><strong>${formatCurrency(total)}</strong></div></section>`;
    }).join('');
    const payer = state.people.find(person => person.id === state.payer);
    const settlements = payer
      ? state.people.filter(person => person.id !== payer.id).map(person => `<div class="split-line"><span>${escapeHtml(person.name)} owes ${escapeHtml(payer.name)}</span><strong>${formatCurrency(getPersonTotal(person.id, state.items, state.assignments, state.charges))}</strong></div>`).join('')
      : '';
    const height = Math.min(7200, Math.max(480, 210 + state.items.length * 38 + state.people.length * 62 + Object.values(state.assignments).reduce((sum, assignments) => sum + assignments.length * 18, 0)));
    const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>
      @page{size:80mm ${height}pt;margin:0}*{box-sizing:border-box}html,body{width:80mm;margin:0;background:#fff;color:#171717;font-family:Arial,Helvetica,sans-serif}body{padding:22pt 20pt 18pt}.receipt{width:100%}header{text-align:center;padding:2pt 0 14pt}h1{font-size:19pt;letter-spacing:2.5pt;margin:0 0 5pt;font-weight:800}.subtitle{font-size:7.5pt;letter-spacing:1.3pt;color:#555;margin:0}.meta{display:flex;justify-content:space-between;gap:8pt;font-size:7.5pt;color:#333;margin:2pt 0}.meta-label{color:#777}.rule{border-top:1px dashed #777;margin:10pt 0}.section-label{font-size:7pt;letter-spacing:1.4pt;font-weight:700;color:#555;margin:12pt 0 7pt}.item{padding:3pt 0 7pt;border-bottom:1px dotted #bbb}.item-name{font-size:9pt;font-weight:600;line-height:1.25;overflow-wrap:anywhere}.item-detail,.split-line{display:flex;justify-content:space-between;gap:8pt;font-size:8pt;line-height:1.45;color:#444;margin-top:3pt}.item-detail strong,.split-line strong{font-weight:600;color:#171717;white-space:nowrap}.totals{padding-top:4pt}.total-line{display:flex;justify-content:space-between;gap:8pt;font-size:8.5pt;line-height:1.6;color:#444}.total-line.grand{font-size:12pt;font-weight:800;color:#111;padding-top:6pt}.person{padding:0 0 11pt;margin-bottom:9pt;border-bottom:1px dotted #aaa}.person-heading{display:flex;justify-content:space-between;gap:8pt;font-size:9pt;font-weight:700;margin-bottom:5pt}.person-total{display:flex;justify-content:space-between;border-top:1px solid #888;margin-top:7pt;padding-top:5pt;font-size:7pt;letter-spacing:.7pt}.person-total strong{font-size:9pt;letter-spacing:0}.muted{font-size:8pt;color:#777;padding:4pt 0}.footer{text-align:center;font-size:7pt;color:#555;padding-top:8pt;line-height:1.5}
    </style></head><body><main class="receipt"><header><h1>SPLITTAB</h1><p class="subtitle">BILL SPLIT RECEIPT</p></header><div class="meta"><span class="meta-label">DATE</span><span>${escapeHtml(receiptDate)}</span></div><div class="rule"></div><div class="section-label">ITEMS</div>${itemRows}<div class="rule"></div><div class="section-label">BILL TOTAL</div><div class="totals"><div class="total-line"><span>Subtotal</span><span>${formatCurrency(billSubtotal)}</span></div>${vatTotal > 0 ? `<div class="total-line"><span>VAT${state.charges.vatMode === 'unit' ? '' : ` (${escapeHtml(String(state.charges.vatPercent))}%)`}</span><span>${formatCurrency(vatTotal)}</span></div>` : ''}${serviceTotal > 0 ? `<div class="total-line"><span>Service${state.charges.serviceMode === 'unit' ? '' : ` (${escapeHtml(String(state.charges.servicePercent))}%)`}</span><span>${formatCurrency(serviceTotal)}</span></div>` : ''}<div class="total-line grand"><span>TOTAL</span><span>${formatCurrency(grandTotal)}</span></div></div><div class="rule"></div><div class="section-label">SPLIT BY PERSON</div>${personSections}${settlements ? `<div class="section-label">SETTLEMENT · ${escapeHtml(payer?.name || '')} PAID</div>${settlements}` : ''}<div class="rule"></div><footer class="footer">Made by kritishd8 on GitHub</footer></main></body></html>`;
    return { html, height };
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
    Alert.alert('Start a fresh split?', 'All current bill data will be cleared.', [
      { text: 'Keep this bill', style: 'cancel' },
      { text: 'Start over', style: 'destructive', onPress: () => { hapticError(); dispatch({ type: 'RESET_STATE' }); showSuccessToast('Ready for a new split.'); } },
    ]);
  };

  const buildPersonReceipt = (person: any) => {
    const assigns = state.assignments[person.id] || [];
    const total = getPersonTotal(person.id, state.items, state.assignments, state.charges);
    const vatAmt = feeForPerson(person.id, 'vat');
    const svcAmt = feeForPerson(person.id, 'service');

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
              <Text style={styles.subItemName}>VAT ({state.charges.vatMode === 'unit' ? 'unit' : `${state.charges.vatPercent}%`})</Text>
              <Text style={styles.subItemPrice}>{formatCurrency(vatAmt)}</Text>
            </View>
          )}
          {svcAmt > 0 && (
            <View style={[styles.receiptLine, styles.subLine]}>
              <Text style={styles.subItemName}>Service ({state.charges.serviceMode === 'unit' ? 'unit' : `${state.charges.servicePercent}%`})</Text>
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

      <View style={styles.receiptsContainer}>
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
          title="Download PDF receipt"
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
    lineHeight: 34,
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
