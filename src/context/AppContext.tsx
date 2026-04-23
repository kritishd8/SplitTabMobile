import * as React from 'react';
import { createContext, useContext, useReducer, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Item, Person, Assignment } from '../types';
import { deepClone, uid } from '../utils/helpers';

const DEFAULT_STATE: AppState = {
  step: 1,
  items: [],
  charges: { vatPercent: 0, servicePercent: 0, showCharges: false },
  people: [{ id: '1', name: 'Person 1' }],
  nameMode: false,
  assignments: {},
  payer: null,
  currentAssignPerson: 0,
};

type AppAction =
  | { type: 'SET_STEP'; payload: number }
  | { type: 'ADD_ITEM'; payload: Omit<Item, 'id'> }
  | { type: 'UPDATE_ITEM'; payload: { id: string; updates: Partial<Item> } }
  | { type: 'REMOVE_ITEM'; payload: string }
  | { type: 'UPDATE_CHARGES'; payload: Partial<AppState['charges']> }
  | { type: 'ADJUST_PEOPLE'; payload: number }
  | { type: 'UPDATE_PERSON_NAME'; payload: { id: string; name: string } }
  | { type: 'TOGGLE_NAME_MODE' }
  | { type: 'SET_ASSIGNMENT'; payload: { personId: string; itemId: string; quantity: number } }
  | { type: 'SET_CURRENT_ASSIGN_PERSON'; payload: number }
  | { type: 'SET_PAYER'; payload: string | null }
  | { type: 'RESET_STATE' }
  | { type: 'LOAD_STATE'; payload: AppState };

const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
    case 'SET_STEP':
      return { ...state, step: action.payload };
    
    case 'ADD_ITEM':
      return {
        ...state,
        items: [...state.items, { id: uid(), ...action.payload }]
      };
    
    case 'UPDATE_ITEM':
      return {
        ...state,
        items: state.items.map(item =>
          item.id === action.payload.id
            ? { ...item, ...action.payload.updates }
            : item
        )
      };
    
    case 'REMOVE_ITEM':
      const removeItemId = action.payload;
      const newAssignments = { ...state.assignments };
      Object.keys(newAssignments).forEach(personId => {
        newAssignments[personId] = newAssignments[personId].filter(a => a.itemId !== removeItemId);
      });
      return {
        ...state,
        items: state.items.filter(i => i.id !== removeItemId),
        assignments: newAssignments
      };
    
    case 'UPDATE_CHARGES':
      return {
        ...state,
        charges: { ...state.charges, ...action.payload }
      };
    
    case 'ADJUST_PEOPLE':
      const current = state.people.length;
      const newCount = Math.max(1, current + action.payload);
      
      if (newCount < current) {
        const removed = state.people.slice(newCount);
        const hasAssign = removed.some(p => (state.assignments[p.id] || []).length > 0);
        if (hasAssign) {
          // Clear assignments for removed people
          const newAssignments = { ...state.assignments };
          removed.forEach(p => delete newAssignments[p.id]);
          return {
            ...state,
            people: state.people.slice(0, newCount),
            assignments: newAssignments,
            currentAssignPerson: Math.min(state.currentAssignPerson, newCount - 1)
          };
        }
        return {
          ...state,
          people: state.people.slice(0, newCount),
          currentAssignPerson: Math.min(state.currentAssignPerson, newCount - 1)
        };
      } else {
        const newPeople = [...state.people];
        for (let i = current; i < newCount; i++) {
          newPeople.push({ id: uid(), name: `Person ${i + 1}` });
        }
        return {
          ...state,
          people: newPeople
        };
      }
    
    case 'UPDATE_PERSON_NAME':
      return {
        ...state,
        people: state.people.map(person =>
          person.id === action.payload.id
            ? { ...person, name: action.payload.name || `Person ${state.people.findIndex(p => p.id === action.payload.id) + 1}` }
            : person
        )
      };
    
    case 'TOGGLE_NAME_MODE':
      return { ...state, nameMode: !state.nameMode };
    
    case 'SET_ASSIGNMENT':
      const { personId, itemId: assignItemId, quantity } = action.payload;
      const assignments = { ...state.assignments };
      if (!assignments[personId]) assignments[personId] = [];
      
      const assigns = assignments[personId];
      const idx = assigns.findIndex(a => a.itemId === assignItemId);
      
      if (quantity <= 0) {
        if (idx >= 0) assigns.splice(idx, 1);
      } else {
        if (idx >= 0) {
          assigns[idx].quantity = quantity;
        } else {
          assigns.push({ itemId: assignItemId, quantity });
        }
      }
      
      return { ...state, assignments };
    
    case 'SET_CURRENT_ASSIGN_PERSON':
      return { ...state, currentAssignPerson: action.payload };
    
    case 'SET_PAYER':
      return { ...state, payer: action.payload };
    
    case 'RESET_STATE':
      return deepClone(DEFAULT_STATE);
    
    case 'LOAD_STATE':
      return action.payload;
    
    default:
      return state;
  }
};

const AppContext = createContext<{
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
} | null>(null);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }: { children: React.ReactNode }) => {
  const [state, dispatch] = useReducer(appReducer, DEFAULT_STATE);

  // Load state from AsyncStorage on mount
  useEffect(() => {
    const loadState = async () => {
      try {
        const storedState = await AsyncStorage.getItem('splittab_state');
        if (storedState) {
          const parsedState = JSON.parse(storedState);
          // If the loaded state has no people, clear it and use default
          if (!parsedState.people || parsedState.people.length === 0) {
            console.log('Clearing corrupted state with no people');
            await AsyncStorage.removeItem('splittab_state');
            dispatch({ type: 'LOAD_STATE', payload: DEFAULT_STATE });
          } else {
            dispatch({ type: 'LOAD_STATE', payload: parsedState });
          }
        }
      } catch (error) {
        console.error('Failed to load state:', error);
        // On error, use default state
        dispatch({ type: 'LOAD_STATE', payload: DEFAULT_STATE });
      }
    };
    loadState();
  }, []);

  // Save state to AsyncStorage whenever it changes
  useEffect(() => {
    const saveState = async () => {
      try {
        await AsyncStorage.setItem('splittab_state', JSON.stringify(state));
      } catch (error) {
        console.error('Failed to save state:', error);
      }
    };
    saveState();
  }, [state]);

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  );
};
