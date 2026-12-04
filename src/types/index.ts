export interface Item {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface Person {
  id: string;
  name: string;
}

export interface Assignment {
  itemId: string;
  quantity: number;
}

export interface Charges {
  vatPercent: number;
  servicePercent: number;
  vatMode?: 'percent' | 'unit';
  serviceMode?: 'percent' | 'unit';
  showCharges: boolean;
}

export interface AppState {
  step: number;
  items: Item[];
  charges: Charges;
  people: Person[];
  nameMode: boolean;
  assignments: Record<string, Assignment[]>;
  payer: string | null;
  currentAssignPerson: number;
}

export interface PersonTotal {
  personId: string;
  subtotal: number;
  total: number;
  vatAmount: number;
  serviceAmount: number;
}
