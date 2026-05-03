import 'react-native-gesture-handler';

/**
 * Нет токена → стек Login / Register. Есть токен → табы и стек с экранами.
 * Водяной знак и защита от скриншота для авторизованной сессии / всего приложения.
 */
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import WatermarkOverlay from './components/WatermarkOverlay';
import { AuthProvider, useAuth } from './context/AuthContext';
import useSecureScreen from './hooks/useSecureScreen';
import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import HomeScreen from './screens/HomeScreen';
import ProfilesScreen from './screens/ProfilesScreen';
import RulesScreen from './screens/RulesScreen';
import ProfileScreen from './screens/ProfileScreen';
import AdminPanelScreen from './screens/AdminPanelScreen';
import SuperAdminPanel from './screens/SuperAdminPanel';
import SectionViewScreen from './screens/SectionViewScreen';
import NewsDetailScreen from './screens/NewsDetailScreen';

const AuthStack = createStackNavigator();
const MainStack = createStackNavigator();
const MainTabs = createBottomTabNavigator();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerTitleAlign: 'center' }}>
      <AuthStack.Screen name="Login" component={LoginScreen} options={{ title: 'Вход' }} />
      <AuthStack.Screen name="Register" component={RegisterScreen} options={{ title: 'Регистрация' }} />
    </AuthStack.Navigator>
  );
}

function MainTabNavigator() {
  return (
    <MainTabs.Navigator screenOptions={{ headerTitleAlign: 'center' }}>
      <MainTabs.Screen name="HomeTab" component={HomeScreen} options={{ title: 'Главная' }} />
      <MainTabs.Screen name="ProfilesTab" component={ProfilesScreen} options={{ title: 'Анкеты' }} />
      <MainTabs.Screen name="RulesTab" component={RulesScreen} options={{ title: 'Правила' }} />
      <MainTabs.Screen name="ProfileTab" component={ProfileScreen} options={{ title: 'Профиль' }} />
    </MainTabs.Navigator>
  );
}

function MainStackNavigator() {
  return (
    <MainStack.Navigator screenOptions={{ headerTitleAlign: 'center' }}>
      <MainStack.Screen name="MainTabs" component={MainTabNavigator} options={{ headerShown: false }} />
      <MainStack.Screen name="AdminPanel" component={AdminPanelScreen} options={{ title: 'Админ-панель' }} />
      <MainStack.Screen name="SuperAdminPanel" component={SuperAdminPanel} options={{ title: 'SuperAdmin' }} />
      <MainStack.Screen
        name="SectionView"
        component={SectionViewScreen}
        options={({ route }) => ({ title: route.params?.title || 'Раздел' })}
      />
      <MainStack.Screen
        name="NewsDetail"
        component={NewsDetailScreen}
        options={({ route }) => ({ title: route.params?.title || 'Новость' })}
      />
    </MainStack.Navigator>
  );
}

function AppContent() {
  const { isLoading, isAuthenticated } = useAuth();

  useSecureScreen({ disableOnUnmount: false });

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#526b57" />
        <Text style={styles.loadingText}>Загрузка…</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return <AuthNavigator />;
  }

  return (
    <View style={styles.container}>
      <MainStackNavigator />
      <WatermarkOverlay opacity={0.06} />
    </View>
  );
}

const App = () => (
  <SafeAreaProvider>
    <AuthProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <AppContent />
      </NavigationContainer>
    </AuthProvider>
  </SafeAreaProvider>
);

export default App;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    gap: 12,
  },
  loadingText: { color: '#94a3b8', fontSize: 14 },
});
