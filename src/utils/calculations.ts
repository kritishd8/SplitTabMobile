import { Item, Assignment, Charges } from '../types';

export const formatCurrency = (n: number): string => {
  const num = parseFloat(n.toString()) || 0;
  return num.toFixed(2);
};

export const getItemSubtotal = (item: Item): number => {
  return (parseFloat(item.unitPrice.toString()) || 0) * (parseFloat(item.quantity.toString()) || 0);
};

export const getBillSubtotal = (items: Item[]): number => {
  return items.reduce((sum, item) => sum + getItemSubtotal(item), 0);
};

export const getBillTotal = (items: Item[], charges: Charges): number => {
  const sub = getBillSubtotal(items);
  if (!charges.showCharges) return sub;
  const vatValue = parseFloat(charges.vatPercent.toString()) || 0;
  const svcValue = parseFloat(charges.servicePercent.toString()) || 0;
  const vat = charges.vatMode === 'unit' ? vatValue : sub * vatValue / 100;
  const svc = charges.serviceMode === 'unit' ? svcValue : sub * svcValue / 100;
  return sub + vat + svc;
};

export const getVatMultiplier = (charges: Charges): number => {
  if (!charges.showCharges) return 1;
  return 1
    + (charges.vatMode === 'unit' ? 0 : (parseFloat(charges.vatPercent.toString()) || 0) / 100)
    + (charges.serviceMode === 'unit' ? 0 : (parseFloat(charges.servicePercent.toString()) || 0) / 100);
};

export const getPersonTotalWithCharges = (personId: string, items: Item[], assignments: Record<string, Assignment[]>, charges: Charges): number => {
  const subtotal = getBillSubtotal(items);
  const personSubtotal = getPersonSubtotal(personId, items, assignments);
  if (!subtotal) return 0;
  const vatValue = parseFloat(charges.vatPercent.toString()) || 0;
  const serviceValue = parseFloat(charges.servicePercent.toString()) || 0;
  const vat = charges.vatMode === 'unit' ? vatValue : subtotal * vatValue / 100;
  const service = charges.serviceMode === 'unit' ? serviceValue : subtotal * serviceValue / 100;
  return personSubtotal + (personSubtotal / subtotal) * (charges.showCharges ? vat + service : 0);
};

export const getRemainingQty = (itemId: string, items: Item[], assignments: Record<string, Assignment[]>): number => {
  const item = items.find(i => i.id === itemId);
  if (!item) return 0;
  const total = parseFloat(item.quantity.toString()) || 0;
  const assigned = Object.values(assignments)
    .flat()
    .filter(a => a.itemId === itemId)
    .reduce((sum, a) => sum + (parseFloat(a.quantity.toString()) || 0), 0);
  return total - assigned;
};

export const getPersonSubtotal = (personId: string, items: Item[], assignments: Record<string, Assignment[]>): number => {
  const assigns = assignments[personId] || [];
  return assigns.reduce((sum, a) => {
    const item = items.find(i => i.id === a.itemId);
    if (!item) return sum;
    return sum + (parseFloat(item.unitPrice.toString()) || 0) * (parseFloat(a.quantity.toString()) || 0);
  }, 0);
};

export const getPersonTotal = (personId: string, items: Item[], assignments: Record<string, Assignment[]>, charges: Charges): number => {
  return getPersonTotalWithCharges(personId, items, assignments, charges);
};

export const getAssignedQtyForPerson = (personId: string, itemId: string, assignments: Record<string, Assignment[]>): number => {
  const assigns = assignments[personId] || [];
  const a = assigns.find(a => a.itemId === itemId);
  return a ? parseFloat(a.quantity.toString()) || 0 : 0;
};

export const getTotalAssignedQty = (itemId: string, assignments: Record<string, Assignment[]>): number => {
  return Object.values(assignments)
    .flat()
    .filter(a => a.itemId === itemId)
    .reduce((sum, a) => sum + (parseFloat(a.quantity.toString()) || 0), 0);
};

export const isFullyAssigned = (items: Item[], assignments: Record<string, Assignment[]>): boolean => {
  return items.every(item => Math.abs(getRemainingQty(item.id, items, assignments)) < 0.001);
};

export const getAssignmentProgress = (items: Item[], assignments: Record<string, Assignment[]>): number => {
  const totalQty = items.reduce((sum, i) => sum + (parseFloat(i.quantity.toString()) || 0), 0);
  const assignedQty = items.reduce((sum, i) => sum + getTotalAssignedQty(i.id, assignments), 0);
  return totalQty === 0 ? 0 : Math.round((assignedQty / totalQty) * 100);
};
