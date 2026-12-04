import { Alert, Platform, ToastAndroid } from 'react-native';

export const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, type === 'error' ? ToastAndroid.LONG : ToastAndroid.SHORT);
  } else {
    Alert.alert(type === 'error' ? 'SplitTab' : 'SplitTab', message);
  }
};

export const showSuccessToast = (message: string) => {
  showToast(message, 'success');
};

export const showErrorToast = (message: string) => {
  showToast(message, 'error');
};

export const showInfoToast = (message: string) => {
  showToast(message, 'info');
};
