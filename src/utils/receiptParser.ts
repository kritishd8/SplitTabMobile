import { Item } from '../types';

export type ScannedItem = Item & {
  confidence: 'high' | 'review';
  sourceLine: string;
  unitPriceIfPrintedTotal?: number;
};
export type ReceiptScanResult = {
  items: ScannedItem[];
  charges: { vatAmount: number; serviceAmount: number };
  detectedTotal: number | null;
  totalSource?: 'ocr' | 'manual';
  adjustedPriceCount: number;
  rawText: string;
};

const amountPattern = /(?:\$|€|£|Rs\.?|NPR\s*)?\s*(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{2})?)/gi;
const moneyTokens = (line: string) => line.match(amountPattern) || [];
const numeric = (value: string) => {
  const cleaned = value.replace(/[^\d.,]/g, '');
  const comma = cleaned.lastIndexOf(',');
  const dot = cleaned.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    return Number(cleaned.slice(0, Math.max(comma, dot)).replace(/[.,]/g, '') + '.' + cleaned.slice(Math.max(comma, dot) + 1));
  }
  if (comma >= 0 && cleaned.length - comma - 1 === 2) return Number(cleaned.replace(',', '.'));
  return Number(cleaned.replace(/,/g, ''));
};
const lastMoney = (line: string) => {
  const token = moneyTokens(line).at(-1);
  return token ? numeric(token) : null;
};
const taxLine = (line: string) => /\b(?:c\s*g\s*s\s*t|g\s*c\s*s\s*t|s\s*g\s*s\s*t|i\s*g\s*s\s*t|g\s*s\s*t|cgst|gcst|sgst|igst|gst|vat|tax|cess|levy)\b/i.test(line);
const serviceLine = (line: string) => /\b(?:service(?:\s*charge|\s*fee)?|gratuity|tip)\b/i.test(line);
const summaryLine = (line: string) => /\b(sub\s*total|grand\s*total|total|balance|change|cash|card|visa|mastercard|thank\s*you|amount\s*(?:due|paid|payable))\b/i.test(line);

const isAmountOnlyLine = (line: string) => {
  const withoutAmounts = line.replace(amountPattern, '').replace(/[$€£%\s.,:;#-]/g, '');
  return withoutAmounts.length === 0 && moneyTokens(line).length > 0;
};

const amountForLabel = (lines: string[], index: number, label: RegExp) => {
  const line = lines[index];
  const match = label.exec(line);
  if (!match) return null;
  const rest = line.slice(match.index + match[0].length);
  const sameLineAmounts = moneyTokens(rest).filter(token => {
    const tokenIndex = rest.indexOf(token);
    return !rest.slice(tokenIndex + token.length).trimStart().startsWith('%');
  });
  const sameLineAmount = sameLineAmounts.at(-1);
  if (sameLineAmount) return numeric(sameLineAmount);

  // OCR engines often put the row label and its value in separate blocks/lines.
  // Only accept adjacent lines that contain a number and no other text.
  for (const neighborIndex of [index + 1, index - 1]) {
    if (neighborIndex < 0 || neighborIndex >= lines.length || !isAmountOnlyLine(lines[neighborIndex])) continue;
    const value = lastMoney(lines[neighborIndex]);
    if (value !== null) return value;
  }
  return null;
};

const detectReceiptTotal = (lines: string[]) => {
  const totalLabels = [
    /\b(?:grand\s*total|net\s*(?:amount|total)|amount\s*(?:due|payable)|balance\s*due)\b/i,
    /\btotal\s*amount\b/i,
    /\btotal\b/i,
    /\bbalance\b/i,
  ];
  for (const label of totalLabels) {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      if (/\b(?:sub\s*total|change|cash|card|visa|mastercard|tax|service)\b/i.test(lines[index])) continue;
      const amount = amountForLabel(lines, index, label);
      if (amount !== null && amount > 0) return amount;
    }
  }
  return null;
};

const detectLabeledCharges = (lines: string[], label: RegExp) => lines.reduce((sum, line, index) => {
  if (!label.test(line)) return sum;
  const amount = amountForLabel(lines, index, label);
  return sum + (amount || 0);
}, 0);

const indianStateOrTerritory = (line: string) => {
  const normalized = line.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const compact = normalized.replace(/\s/g, '');
  const states = ['andhra pradesh', 'arunachal pradesh', 'assam', 'bihar', 'chhattisgarh', 'goa', 'gujarat', 'haryana', 'himachal pradesh', 'jharkhand', 'karnataka', 'kerala', 'madhya pradesh', 'maharashtra', 'manipur', 'meghalaya', 'mizoram', 'nagaland', 'odisha', 'punjab', 'rajasthan', 'sikkim', 'tamil nadu', 'telangana', 'tripura', 'uttar pradesh', 'uttarakhand', 'west bengal', 'andaman and nicobar', 'chandigarh', 'dadra and nagar haveli', 'daman and diu', 'delhi', 'jammu and kashmir', 'ladakh', 'lakshadweep', 'puducherry'];
  return states.some(state => {
    const compactState = state.replace(/\s/g, '');
    if (normalized.includes(state)) {
      const remainder = normalized.replace(state, '').split(/\s+/).filter(Boolean);
      return remainder.every(token => /^\d+$/.test(token));
    }
    if (!compact.includes(compactState)) return false;
    const remainder = compact.replace(compactState, '');
    return /^\d*$/.test(remainder);
  });
};

const metadataLine = (line: string) => indianStateOrTerritory(line) || /\b(food\s*court|restaurant|diner|cafe|coffee|location|address|table|guest|server|order|check|receipt|date|time|tel|phone|mobile|contact|www\.|https?:|street|st\.|avenue|ave\.|road|rd\.|blvd|cashier|terminal|auth|approval|transaction|txn|reference|ref\s*(?:no|#)|gstin|fssai|pin\s*code|pincode|postal|zip\s*code|invoice\s*(?:no|#)|bill\s*(?:no|#)|order\s*(?:no|#))\b/i.test(line);

const parseItem = (line: string): ScannedItem | null => {
  if (summaryLine(line) || metadataLine(line) || taxLine(line) || serviceLine(line) || /\b(discount|coupon|promo|savings|rounding|change due)\b/i.test(line)) return null;
  const quantityMatch = line.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:x|×|pcs?|items?)\b/i);
  const quantity = quantityMatch ? numeric(quantityMatch[1]) : 1;
  const quantityStart = quantityMatch?.index ?? -1;
  const quantityEnd = quantityMatch ? quantityStart + quantityMatch[0].length : -1;
  const prices = [...line.matchAll(new RegExp(amountPattern.source, amountPattern.flags))]
    .filter(match => !(quantityMatch && match.index! >= quantityStart && match.index! < quantityEnd))
    .map(match => numeric(match[0]))
    .filter(Number.isFinite);
  if (!prices.length) return null;
  const name = line
    .replace(new RegExp(amountPattern.source, amountPattern.flags), '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:x|×|pcs?|items?)\b/gi, '')
    .replace(/\b(?:x|×)\b/gi, '')
    .replace(/[|:_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || (name.match(/[a-z]/gi) || []).length < 2 || quantity <= 0) return null;
  const hasUnitAndTotal = prices.length >= 2 && quantity > 1;
  const lineTotal = prices[prices.length - 1];
  const precedingPrice = hasUnitAndTotal ? prices[prices.length - 2] : null;
  const unitAndTotalAgree = precedingPrice !== null
    && Math.abs(precedingPrice * quantity - lineTotal) <= Math.max(0.05, lineTotal * 0.005);
  const unitPrice = unitAndTotalAgree ? precedingPrice : lineTotal;
  const unitPriceIfPrintedTotal = quantity > 1 && !unitAndTotalAgree ? lineTotal / quantity : undefined;
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  return {
    id: `scan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    quantity,
    unitPrice,
    confidence: unitAndTotalAgree || quantity === 1 ? 'high' : 'review',
    sourceLine: line,
    ...(unitPriceIfPrintedTotal ? { unitPriceIfPrintedTotal } : {}),
  };
};

const reconcileQuantityPrices = (items: ScannedItem[], targetSubtotal: number) => {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const differenceCents = Math.round((subtotal - targetSubtotal) * 100);
  const tolerance = Math.max(5, Math.min(100, Math.round(Math.abs(targetSubtotal) * 0.001 * 100)));
  if (differenceCents <= tolerance) return { items, adjustedPriceCount: 0 };

  const candidates = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.unitPriceIfPrintedTotal !== undefined)
    .map(({ item, index }) => ({
      index,
      reductionCents: Math.round((item.unitPrice - item.unitPriceIfPrintedTotal!) * item.quantity * 100),
    }))
    .filter(candidate => candidate.reductionCents > 0 && candidate.reductionCents <= differenceCents + tolerance);
  if (!candidates.length) return { items, adjustedPriceCount: 0 };

  let sums = new Map<number, number[]>([[0, []]]);
  for (const candidate of candidates) {
    const next = new Map(sums);
    for (const [sum, selected] of sums) {
      const candidateSum = sum + candidate.reductionCents;
      if (candidateSum <= differenceCents + tolerance && !next.has(candidateSum)) {
        next.set(candidateSum, [...selected, candidate.index]);
      }
    }
    if (next.size > 8192) {
      sums = new Map([...next.entries()]
        .sort((a, b) => Math.abs(differenceCents - a[0]) - Math.abs(differenceCents - b[0]))
        .slice(0, 8192));
    } else {
      sums = next;
    }
  }

  const best = [...sums.entries()]
    .filter(([sum, selected]) => selected.length > 0 && Math.abs(differenceCents - sum) <= tolerance)
    .sort((a, b) => Math.abs(differenceCents - a[0]) - Math.abs(differenceCents - b[0]))[0];
  if (!best) return { items, adjustedPriceCount: 0 };

  const adjustedIndexes = new Set(best[1]);
  return {
    items: items.map((item, index) => adjustedIndexes.has(index)
      ? { ...item, unitPrice: item.unitPriceIfPrintedTotal!, confidence: 'review' as const }
      : item),
    adjustedPriceCount: adjustedIndexes.size,
  };
};

export const parseReceipt = (text: string): ReceiptScanResult => {
  const lines = text.split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const parsedItems = lines.map(parseItem).filter((item): item is ScannedItem => !!item);
  const taxAmount = detectLabeledCharges(lines, /\b(?:c\s*g\s*s\s*t|g\s*c\s*s\s*t|s\s*g\s*s\s*t|i\s*g\s*s\s*t|g\s*s\s*t|cgst|gcst|sgst|igst|gst|vat|tax|cess|levy)\b/i);
  const serviceAmount = detectLabeledCharges(lines, /\b(?:service(?:\s*charge|\s*fee)?|gratuity|tip)\b/i);
  const detectedTotal = detectReceiptTotal(lines);
  const reconciled = detectedTotal !== null
    ? reconcileQuantityPrices(parsedItems, detectedTotal - taxAmount - serviceAmount)
    : { items: parsedItems, adjustedPriceCount: 0 };
  return {
    items: reconciled.items,
    charges: { vatAmount: taxAmount, serviceAmount },
    detectedTotal,
    ...(detectedTotal !== null ? { totalSource: 'ocr' as const } : {}),
    adjustedPriceCount: reconciled.adjustedPriceCount,
    rawText: text,
  };
};

export const applyManualReceiptTotal = (result: ReceiptScanResult, total: number): ReceiptScanResult => {
  const targetSubtotal = total - result.charges.vatAmount - result.charges.serviceAmount;
  const reconciled = reconcileQuantityPrices(result.items, targetSubtotal);
  return {
    ...result,
    items: reconciled.items,
    detectedTotal: total,
    totalSource: 'manual',
    adjustedPriceCount: reconciled.adjustedPriceCount,
  };
};
