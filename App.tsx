import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/AppNavigator';
import { COLORS } from './src/constants/theme';

export default function App() {
  const [fontsLoaded] = useFonts({
    'NeueMachina-Light': require('./assets/fonts/NeueMachina/NeueMachina-Light.otf'),
    'NeueMachina-Regular': require('./assets/fonts/NeueMachina/NeueMachina-Regular.otf'),
    'NeueMachina-Ultrabold': require('./assets/fonts/NeueMachina/NeueMachina-Ultrabold.otf'),
  });

  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;

  return (
    <SafeAreaProvider>
      <AppNavigator />
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
