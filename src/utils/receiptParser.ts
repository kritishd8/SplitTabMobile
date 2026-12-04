import { Item } from '../types';

export type ScannedItem = Item & { confidence: 'high' | 'review'; sourceLine: string };
export type ReceiptScanResult = {
  items: ScannedItem[];
  charges: { vatAmount: number; serviceAmount: number };
  detectedTotal: number | null;
  rawText: string;
};

const moneyTokens = (line: string) => line.match(/(?:\$|€|£|Rs\.?|NPR\s*)?\s*\d{1,6}(?:[,.]\d{2})?/gi) || [];
const numeric = (value: string) => Number(value.replace(/,/g, ''));
const lastMoney = (line: string) => {
  const token = moneyTokens(line).at(-1);
  return token ? numeric(token.replace(/[^\d.,]/g, '')) : null;
};
const summaryLine = (line: string) => /\b(sub\s*total|grand\s*total|total|balance|change|cash|card|visa|mastercard|thank\s*you|amount\s*due)\b/i.test(line);
const metadataLine = (line: string) => /\b(food\s*court|restaurant|diner|cafe|coffee|location|address|table|guest|server|order|check|receipt|date|time|tel|phone|www\.|https?:|street|st\.|avenue|ave\.|road|rd\.|blvd|cashier|terminal|auth|approval)\b/i.test(line);

const parseItem = (line: string): ScannedItem | null => {
  if (summaryLine(line) || metadataLine(line) || /\b(vat|tax|service|tip|discount|coupon|promo|savings|rounding|change due)\b/i.test(line)) return null;
  const quantityMatch = line.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:x|×|pcs?|items?)\b/i);
  const quantity = quantityMatch ? numeric(quantityMatch[1]) : 1;
  const quantityStart = quantityMatch?.index ?? -1;
  const quantityEnd = quantityMatch ? quantityStart + quantityMatch[0].length : -1;
  const prices = [...line.matchAll(/(?:\$|€|£|Rs\.?|NPR\s*)?\s*\d{1,6}(?:[,.]\d{2})?/gi)]
    .filter(match => !(quantityMatch && match.index! >= quantityStart && match.index! < quantityEnd))
    .map(match => numeric(match[0].replace(/[^\d.,]/g, '')))
    .filter(Number.isFinite);
  if (!prices.length) return null;
  const name = line
    .replace(/(?:\$|€|£|Rs\.?|NPR\s*)?\s*\d{1,6}(?:[,.]\d{2})?/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:x|×|pcs?|items?)\b/gi, '')
    .replace(/\b(?:x|×)\b/gi, '')
    .replace(/[|:_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || (name.match(/[a-z]/gi) || []).length < 2 || quantity <= 0) return null;
  const hasUnitAndTotal = prices.length >= 2 && quantity > 1;
  const lineTotal = prices[prices.length - 1];
  const unitPrice = hasUnitAndTotal ? prices[prices.length - 2] : lineTotal / quantity;
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  return {
    id: `scan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    quantity,
    unitPrice,
    confidence: hasUnitAndTotal || quantity === 1 ? 'high' : 'review',
    sourceLine: line,
  };
};

export const parseReceipt = (text: string): ReceiptScanResult => {
  const lines = text.split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const items = lines.map(parseItem).filter((item): item is ScannedItem => !!item);
  const vatLine = lines.find(line => /\b(vat|tax)\b/i.test(line));
  const serviceLine = lines.find(line => /\b(service|service\s*charge|tip)\b/i.test(line));
  const totalLine = [...lines].reverse().find(line => /\b(grand\s*total|total|balance|amount\s*due)\b/i.test(line));
  return {
    items,
    charges: { vatAmount: vatLine ? lastMoney(vatLine) || 0 : 0, serviceAmount: serviceLine ? lastMoney(serviceLine) || 0 : 0 },
    detectedTotal: totalLine ? lastMoney(totalLine) : null,
    rawText: text,
  };
};
