import { StatusBar } from 'expo-status-bar';
import { AppNavigator } from './src/AppNavigator';
import { COLORS } from './src/constants/theme';

export default function App() {
  return (
    <>
      <AppNavigator />
      <StatusBar style="light" backgroundColor={COLORS.bg} />
    </>
  );
}
