import React, { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useApp } from '../context/AppContext';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { COLORS, FONT_FAMILY, FONT_SIZES, SIZES } from '../constants/theme';
import { getBillSubtotal, formatCurrency } from '../utils/calculations';
import { hapticLight, hapticMedium, hapticSuccess } from '../utils/haptics';
import { applyManualReceiptTotal, parseReceipt, ReceiptScanResult, ScannedItem } from '../utils/receiptParser';

export const ItemsScreen: React.FC = () => {
  const { state, dispatch } = useApp();
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ReceiptScanResult | null>(null);
  const [manualTotal, setManualTotal] = useState('');

  const updateItem = (id: string, updates: Record<string, string | number>) => dispatch({ type: 'UPDATE_ITEM', payload: { id, updates } });
  const addItem = () => {
    hapticLight();
    dispatch({ type: 'ADD_ITEM', payload: { name: '', quantity: 1, unitPrice: 0 } });
  };
  const chooseReceipt = async (camera: boolean) => {
    if (isRunningInExpoGo()) {
      Alert.alert(
        'Receipt scanning needs the SplitTab app',
        'Expo Go does not include the on-device OCR engine. Install the SplitTab standalone APK to scan receipts; manual bill splitting works here.',
      );
      return;
    }
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera access needed', 'Allow camera access to take a receipt photo.');
        return;
      }
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.accessPrivileges === 'none') {
        Alert.alert('Photo access needed', 'Allow photo access to choose a receipt.');
        return;
      }
    }
    const picker = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    let picked;
    try {
      picked = await picker({ mediaTypes: ['images'], quality: 1, allowsEditing: true });
    } catch {
      Alert.alert('Could not open photos', 'Try again or add the items manually.');
      return;
    }
    if (picked.canceled || !picked.assets?.[0]) return;
    const selectedAsset = picked.assets[0];
    setScanning(true);
    setScanResult(null);
    let scanStage = 'preparing the selected image';
    try {
      // Android's system photo picker can return a temporary content:// URI. Re-encode
      // it into our cache so ML Kit always receives a stable, readable local image.
      // Cap the longest edge to keep bitmap decoding safe on lower-memory phones.
      const longestEdge = Math.max(selectedAsset.width || 0, selectedAsset.height || 0);
      const resizeActions = longestEdge > 2400
        ? [{ resize: selectedAsset.width >= selectedAsset.height
          ? { width: 2400 }
          : { height: 2400 } }]
        : [];
      const preparedImage = await ImageManipulator.manipulateAsync(
        selectedAsset.uri,
        resizeActions,
        { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG },
      );
      scanStage = 'reading the receipt';
      const { recognizeText } = await import('expo-mlkit-ocr');
      const recognition = await recognizeText(preparedImage.uri);
      scanStage = 'processing the recognized text';
      const parsed = parseReceipt(recognition.text);
      if (!parsed.items.length) {
        Alert.alert('No items found', 'Try a clear, straight-on photo showing the item names and prices. You can also add items manually.');
      } else {
        setScanResult(parsed);
        setManualTotal('');
        hapticSuccess();
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorCode = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
      const diagnostic = [errorCode, errorMessage].filter(Boolean).join(' — ').slice(0, 240);
      if (/ExpoMlkitOcr|native module/i.test(`${errorCode} ${errorMessage}`)) {
        Alert.alert('Receipt scanner unavailable', 'This app build does not include the OCR engine. Install the latest SplitTab standalone APK.');
      } else {
        Alert.alert(
          'Could not scan receipt',
          `${scanStage}${diagnostic ? `: ${diagnostic}` : '.'}\n\nTry another photo or enter the items manually.`,
        );
      }
    } finally {
      setScanning(false);
    }
  };
  const updateScannedItem = (id: string, updates: Partial<ScannedItem>) => setScanResult(current => current ? ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...updates } : item) }) : current);
  const applyEnteredTotal = () => {
    const total = Number(manualTotal.replace(/,/g, '').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(total) || total <= 0) {
      Alert.alert('Enter the bill total', 'Type the final amount paid, including tax and service charges.');
      return;
    }
    setScanResult(current => current ? applyManualReceiptTotal(current, total) : current);
    Keyboard.dismiss();
    hapticSuccess();
  };
  const importReceipt = () => {
    if (!scanResult) return;
    scanResult.items.forEach(({ confidence: _confidence, sourceLine: _sourceLine, ...item }) => {
      dispatch({ type: 'ADD_ITEM', payload: { name: item.name, quantity: item.quantity, unitPrice: item.unitPrice } });
    });
    const { vatAmount, serviceAmount } = scanResult.charges;
    dispatch({ type: 'UPDATE_CHARGES', payload: {
      showCharges: state.charges.showCharges || vatAmount > 0 || serviceAmount > 0,
      vatPercent: vatAmount || state.charges.vatPercent,
      vatMode: vatAmount ? 'unit' : state.charges.vatMode || 'percent',
      servicePercent: serviceAmount || state.charges.servicePercent,
      serviceMode: serviceAmount ? 'unit' : state.charges.serviceMode || 'percent',
    } });
    setScanResult(null);
    hapticSuccess();
  };

  const subtotal = getBillSubtotal(state.items);
  const chargeAmount = (kind: 'vat' | 'service') => {
    if (!state.charges.showCharges) return 0;
    const amount = Number(state.charges[`${kind}Percent`]) || 0;
    return state.charges[`${kind}Mode`] === 'unit' ? amount : subtotal * amount / 100;
  };
  const vat = chargeAmount('vat');
  const service = chargeAmount('service');
  const scannedSubtotal = scanResult?.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) || 0;
  const scannedChargeTotal = (scanResult?.charges.vatAmount || 0) + (scanResult?.charges.serviceAmount || 0);
  const scanTotalMismatch = scanResult?.detectedTotal !== null && scanResult?.detectedTotal !== undefined
    && Math.abs(scanResult.detectedTotal - scannedSubtotal - scannedChargeTotal) > 0.03;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Step 1 of 4</Text>
        <Text style={styles.title}>What’s on the bill?</Text>
      </View>

      <View style={styles.scanCard}>
        <View style={styles.scanIcon}><Text style={styles.scanIconText}>↗</Text></View>
        <Text style={styles.scanTitle}>Have a receipt?</Text>
        <Text style={styles.scanDescription}>Crop to the item rows and tax or service lines. Trim the shop header, address, phone numbers and footer codes.</Text>
        <View style={styles.scanActions}>
          <Button title="Take photo" onPress={() => chooseReceipt(true)} disabled={scanning} style={styles.scanButton} />
          <Button title="Choose photo" variant="secondary" onPress={() => chooseReceipt(false)} disabled={scanning} style={styles.scanButton} />
        </View>
        {scanning && <View style={styles.scanning}><ActivityIndicator color={COLORS.text} /><Text style={styles.scanningText}>Reading receipt on this device…</Text></View>}
        {scanResult && (
          <View style={styles.review}>
            <View style={styles.reviewHeader}>
              <View><Text style={styles.reviewTitle}>Review detected items</Text><Text style={styles.reviewSub}>{scanResult.items.length} item{scanResult.items.length === 1 ? '' : 's'} found · check the names and prices</Text></View>
              <TouchableOpacity onPress={() => setScanResult(null)}><Text style={styles.close}>×</Text></TouchableOpacity>
            </View>
            {scanResult.adjustedPriceCount > 0 && <Text style={styles.detectedCharges}>Adjusted {scanResult.adjustedPriceCount} quantity price{scanResult.adjustedPriceCount === 1 ? '' : 's'} to better match the receipt total. Please review.</Text>}
            {scanResult.items.map(item => (
              <View key={item.id} style={styles.reviewItem}>
                <Input value={item.name} placeholder="Item name" onChangeText={name => updateScannedItem(item.id, { name })} style={styles.reviewName} />
                <View style={styles.reviewNumbers}>
                  <Input value={String(item.quantity)} keyboardType="decimal-pad" onChangeText={value => updateScannedItem(item.id, { quantity: Number(value) || 0, confidence: 'review' })} style={styles.reviewNumber} />
                  <Text style={styles.multiply}>×</Text>
                  <Input value={String(item.unitPrice)} keyboardType="decimal-pad" onChangeText={value => updateScannedItem(item.id, { unitPrice: Number(value) || 0 })} style={styles.reviewPrice} />
                  <TouchableOpacity onPress={() => setScanResult(current => current ? ({ ...current, items: current.items.filter(row => row.id !== item.id) }) : current)}><Text style={styles.remove}>×</Text></TouchableOpacity>
                </View>
                {item.confidence === 'review' && <Text style={styles.checkHint}>Check quantity — only one price was clear</Text>}
              </View>
            ))}
            {(scanResult.charges.vatAmount > 0 || scanResult.charges.serviceAmount > 0) && <Text style={styles.detectedCharges}>Detected on receipt · VAT {formatCurrency(scanResult.charges.vatAmount)} · Service {formatCurrency(scanResult.charges.serviceAmount)}</Text>}
            {scanResult.detectedTotal !== null && <Text style={[styles.totalCheck, scanTotalMismatch && styles.totalMismatch]}>{scanTotalMismatch ? `${scanResult.totalSource === 'manual' ? 'Entered total' : 'Receipt total'} ${formatCurrency(scanResult.detectedTotal)} · these lines add to ${formatCurrency(scannedSubtotal + scannedChargeTotal)}. Check for missed items or charges.` : `${scanResult.totalSource === 'manual' ? 'Entered total matches' : 'Receipt total matches the detected lines'} · ${formatCurrency(scanResult.detectedTotal)}`}</Text>}
            {(scanResult.detectedTotal === null || (scanResult.totalSource === 'manual' && scanTotalMismatch)) && <View style={styles.fixBill}>
              <Text style={styles.fixBillTitle}>{scanResult.totalSource === 'manual' ? 'Try another total' : 'Fix the bill'}</Text>
              <Text style={styles.fixBillDescription}>Enter the final amount paid, including tax and service. We’ll compare it with the scanned items and check whether quantity prices were read as line totals.</Text>
              <View style={styles.fixBillRow}>
                <Input value={manualTotal} onChangeText={setManualTotal} placeholder="Total paid" keyboardType="decimal-pad" accessibilityLabel="Receipt total including tax and service" style={styles.fixBillInput} />
                <Button title={scanResult.totalSource === 'manual' ? 'Recheck' : 'Check & fix'} onPress={applyEnteredTotal} style={styles.fixBillButton} />
              </View>
            </View>}
            <View style={styles.reviewActions}>
              <Button title="Discard" variant="secondary" onPress={() => setScanResult(null)} style={styles.reviewAction} />
              <Button title="Add to bill" onPress={importReceipt} disabled={!scanResult.items.length} style={styles.reviewAction} />
            </View>
          </View>
        )}
      </View>

      {state.items.map((item, index) => (
        <View key={item.id} style={styles.itemCard}>
          <View style={styles.itemHeader}>
            <Text style={styles.itemNumber}>ITEM {String(index + 1).padStart(2, '0')}</Text>
            <View style={styles.itemHeaderRight}>
              <Text style={styles.itemTotal}>{formatCurrency(item.quantity * item.unitPrice)}</Text>
              <TouchableOpacity style={styles.removeButton} onPress={() => dispatch({ type: 'REMOVE_ITEM', payload: item.id })}><Text style={styles.removeButtonText}>×</Text></TouchableOpacity>
            </View>
          </View>
          <Text style={styles.label}>Item name</Text>
          <Input placeholder="e.g. Chicken Momo" value={item.name} onChangeText={name => updateItem(item.id, { name })} style={styles.nameInput} />
          <View style={styles.inputRow}>
            <View style={styles.inputColumn}><Text style={styles.label}>Qty</Text><Input keyboardType="decimal-pad" value={String(item.quantity || '')} onChangeText={value => updateItem(item.id, { quantity: Number(value) || 0 })} /></View>
            <View style={styles.inputColumn}><Text style={styles.label}>Unit price</Text><Input keyboardType="decimal-pad" value={String(item.unitPrice || '')} onChangeText={value => updateItem(item.id, { unitPrice: Number(value) || 0 })} /></View>
          </View>
        </View>
      ))}

      <Button title="＋  Add item" onPress={addItem} variant="ghost" style={styles.addButton} />

      <TouchableOpacity style={styles.chargeToggle} onPress={() => { hapticMedium(); dispatch({ type: 'UPDATE_CHARGES', payload: { showCharges: !state.charges.showCharges } }); }}>
        <View style={[styles.toggle, state.charges.showCharges && styles.toggleOn]}><View style={[styles.toggleKnob, state.charges.showCharges && styles.toggleKnobOn]} /></View>
        <Text style={styles.toggleText}>Add VAT / Service charge?</Text>
      </TouchableOpacity>
      {state.charges.showCharges && <View style={styles.chargeFields}>
        {(['vat', 'service'] as const).map(kind => {
          const mode = state.charges[`${kind}Mode`] || 'percent';
          return <View key={kind} style={styles.chargeField}>
            <Text style={styles.label}>{kind === 'vat' ? 'VAT' : 'Service'} {mode === 'unit' ? 'amount' : 'rate'}</Text>
            <View style={styles.chargeInputRow}>
              <Input keyboardType="decimal-pad" value={String(state.charges[`${kind}Percent`] || '')} onChangeText={value => dispatch({ type: 'UPDATE_CHARGES', payload: { [`${kind}Percent`]: Number(value) || 0 } })} style={styles.chargeInput} />
              <TouchableOpacity style={styles.modeButton} onPress={() => dispatch({ type: 'UPDATE_CHARGES', payload: { [`${kind}Mode`]: mode === 'unit' ? 'percent' : 'unit' } })}><Text style={styles.modeText}>{mode === 'unit' ? 'UNIT' : '%'}</Text></TouchableOpacity>
            </View>
          </View>;
        })}
      </View>}

      {state.items.length > 0 && <View style={styles.billSummary}>
        <SummaryRow label="Subtotal" value={subtotal} />
        {vat > 0 && <SummaryRow label={`VAT (${state.charges.vatMode === 'unit' ? 'unit' : `${state.charges.vatPercent}%`})`} value={vat} />}
        {service > 0 && <SummaryRow label={`Service (${state.charges.serviceMode === 'unit' ? 'unit' : `${state.charges.servicePercent}%`})`} value={service} />}
        <View style={styles.totalRow}><Text style={styles.totalLabel}>Bill Total</Text><Text style={styles.totalValue}>{formatCurrency(subtotal + vat + service)}</Text></View>
      </View>}
      <View style={{ height: 24 }} />
    </ScrollView>
  );
};

const SummaryRow = ({ label, value }: { label: string; value: number }) => <View style={styles.summaryRow}><Text style={styles.summaryLabel}>{label}</Text><Text style={styles.summaryValue}>{formatCurrency(value)}</Text></View>;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg }, content: { padding: SIZES.padding, paddingBottom: 100 },
  header: { marginBottom: 24 }, eyebrow: { fontSize: 11, letterSpacing: 2, color: COLORS.accent, marginBottom: 8, fontFamily: FONT_FAMILY.medium, textTransform: 'uppercase' },
  title: { fontSize: 28, fontFamily: FONT_FAMILY.bold, lineHeight: 34, color: COLORS.text },
  scanCard: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: SIZES.radius, padding: 16, marginBottom: 16 }, scanIcon: { height: 34, width: 34, borderRadius: 10, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, scanIconText: { color: COLORS.text, fontSize: 22, fontFamily: FONT_FAMILY.regular }, scanTitle: { color: COLORS.text, fontFamily: FONT_FAMILY.bold, fontSize: 17 }, scanDescription: { color: COLORS.textMuted, fontFamily: FONT_FAMILY.regular, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 14 }, scanActions: { flexDirection: 'row', gap: 8 }, scanButton: { flex: 1 }, scanning: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 14 }, scanningText: { color: COLORS.textMuted, fontFamily: FONT_FAMILY.regular, fontSize: 12 },
  review: { borderTopWidth: 1, borderTopColor: COLORS.border, marginTop: 16, paddingTop: 14 }, reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }, reviewTitle: { color: COLORS.text, fontFamily: FONT_FAMILY.bold, fontSize: 14 }, reviewSub: { color: COLORS.textMuted, fontFamily: FONT_FAMILY.regular, fontSize: 11, marginTop: 4 }, close: { color: COLORS.textMuted, fontSize: 26, lineHeight: 26 }, reviewItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border }, reviewName: { marginBottom: 7 }, reviewNumbers: { flexDirection: 'row', alignItems: 'center', gap: 8 }, reviewNumber: { width: 58 }, reviewPrice: { flex: 1 }, multiply: { color: COLORS.textMuted }, remove: { color: COLORS.danger, fontSize: 24, paddingHorizontal: 4 }, checkHint: { color: '#e7bd75', fontSize: 10, fontFamily: FONT_FAMILY.regular, marginTop: 5 }, detectedCharges: { color: COLORS.textMuted, fontFamily: FONT_FAMILY.regular, fontSize: 11, marginTop: 10 }, totalCheck: { color: COLORS.textMuted, fontFamily: FONT_FAMILY.regular, fontSize: 11, lineHeight: 17, marginTop: 10 }, totalMismatch: { color: '#e7bd75' }, fixBill: { marginTop: 14, padding: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: SIZES.radiusSm, backgroundColor: COLORS.surface2 }, fixBillTitle: { color: COLORS.text, fontFamily: FONT_FAMILY.bold, fontSize: 13 }, fixBillDescription: { color: COLORS.textMuted, fontFamily: FONT_FAMILY.regular, fontSize: 11, lineHeight: 16, marginTop: 5, marginBottom: 10 }, fixBillRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, fixBillInput: { flex: 1 }, fixBillButton: { minWidth: 120 }, reviewActions: { flexDirection: 'row', gap: 8, marginTop: 14 }, reviewAction: { flex: 1 },
  itemCard: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: SIZES.radius, padding: 16, marginBottom: 12 }, itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }, itemNumber: { fontSize: 10, letterSpacing: 1, color: COLORS.accent, fontFamily: FONT_FAMILY.medium }, itemHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 10 }, itemTotal: { color: COLORS.accent, fontSize: 16, fontFamily: FONT_FAMILY.bold }, removeButton: { width: 28, height: 28, borderColor: COLORS.border, borderWidth: 1, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }, removeButtonText: { color: COLORS.textMuted, fontSize: 20, lineHeight: 22 }, label: { fontSize: 11, color: COLORS.textMuted, marginBottom: 6, letterSpacing: 0.4, fontFamily: FONT_FAMILY.regular }, nameInput: { marginBottom: 12 }, inputRow: { flexDirection: 'row', gap: 10 }, inputColumn: { flex: 1 }, addButton: { marginBottom: 14 },
  chargeToggle: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2 }, toggle: { width: 42, height: 24, backgroundColor: COLORS.border, borderRadius: 12, justifyContent: 'center' }, toggleOn: { backgroundColor: COLORS.text }, toggleKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', marginLeft: 3 }, toggleKnobOn: { marginLeft: 21, backgroundColor: COLORS.bg }, toggleText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT_FAMILY.regular }, chargeFields: { flexDirection: 'row', gap: 10, marginBottom: 14 }, chargeField: { flex: 1 }, chargeInputRow: { flexDirection: 'row', gap: 6 }, chargeInput: { flex: 1 }, modeButton: { minWidth: 44, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, justifyContent: 'center', alignItems: 'center' }, modeText: { color: COLORS.text, fontSize: 12, fontFamily: FONT_FAMILY.medium },
  billSummary: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: SIZES.radius, padding: 16, marginTop: 6 }, summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }, summaryLabel: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT_FAMILY.regular }, summaryValue: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT_FAMILY.regular }, totalRow: { borderTopColor: COLORS.border, borderTopWidth: 1, marginTop: 7, paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between' }, totalLabel: { color: COLORS.text, fontSize: 13, fontFamily: FONT_FAMILY.bold }, totalValue: { color: COLORS.text, fontSize: 16, fontFamily: FONT_FAMILY.bold },
});
