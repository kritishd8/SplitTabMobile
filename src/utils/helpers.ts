export const uid = (): string => {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
};

export const deepClone = <T>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj));
};

export const getInitials = (name: string): string => {
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
};

export const showError = (message: string): void => {
  // This will be implemented with React Native Alert
  console.error('Error:', message);
};

export const validateStep = (step: number, items: any[], people: any[], assignments: any): string | null => {
  if (step === 1) {
    if (items.length === 0) return 'Add at least one item first.';
    if (!items.every(i => i.name.trim())) return 'All items need a name.';
  } else if (step === 2) {
    if (!people.length || people.length < 1) return 'Need at least 1 person.';
  } else if (step === 4) {
    // This will be checked with the actual isFullyAssigned function
  }
  return null;
};
