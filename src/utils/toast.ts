import Toast from 'react-native-simple-toast';

export const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
  switch (type) {
    case 'success':
      Toast.show(message, Toast.SHORT);
      break;
    case 'error':
      Toast.show(message, Toast.LONG);
      break;
    case 'info':
    default:
      Toast.show(message, Toast.SHORT);
      break;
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
