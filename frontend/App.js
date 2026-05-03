import 'react-native-gesture-handler';

/**
 * Нет токена → стек Login / Register / GodModeLogin. Есть токен → табы и общий стек.
 * Порядок табов: Лента | Группы | Анкеты | Приватные чаты | [Все чаты для GOD] | Профиль.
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
import { GodModeProvider } from './context/GodModeProvider';
import useSecureScreen from './hooks/useSecureScreen';
import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import GodModeLoginScreen from './screens/GodModeLoginScreen';
import HomeScreen from './screens/HomeScreen';
import GroupsPickerScreen from './screens/GroupsPickerScreen';
import ProfilesScreen from './screens/ProfilesScreen';
import PrivateChatsListScreen from './screens/PrivateChatsListScreen';
import PrivateChatRoomScreen from './screens/PrivateChatRoomScreen';
import NewPrivateChatScreen from './screens/NewPrivateChatScreen';
import CreatePrivateGroupScreen from './screens/CreatePrivateGroupScreen';
import RulesScreen from './screens/RulesScreen';
import ProfileScreen from './screens/ProfileScreen';
import AdminPanelScreen from './screens/AdminPanelScreen';
import SuperAdminPanel from './screens/SuperAdminPanel';
import SectionViewScreen from './screens/SectionViewScreen';
import NewsDetailScreen from './screens/NewsDetailScreen';
import InviteScreen from './screens/InviteScreen';
import NotificationScreen from './screens/NotificationScreen';
import InviteConfirmScreen from './screens/InviteConfirmScreen';
import ChatsListScreen from './screens/ChatsListScreen';
import CreateChatScreen from './screens/CreateChatScreen';
import ChatRoomScreen from './screens/ChatRoomScreen';
import ChatMembersScreen from './screens/ChatMembersScreen';
import PollCreateScreen from './screens/PollCreateScreen';
import PollResultsScreen from './screens/PollResultsScreen';
import EventsScreen from './screens/EventsScreen';
import AuditLogScreen from './screens/AuditLogScreen';

import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

const AuthStack = createStackNavigator();
const MainStack = createStackNavigator();
const MainTabs = createBottomTabNavigator();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerTitleAlign: 'center' }}>
      <AuthStack.Screen name="Login" component={LoginScreen} options={{ title: 'Вход' }} />
      <AuthStack.Screen
        name="GodModeLogin"
        component={GodModeLoginScreen}
        options={{
          title: 'Режим бога',
          headerStyle: { backgroundColor: '#0f172a' },
          headerTintColor: '#f8fafc',
          headerTitleStyle: { color: '#f8fafc' },
        }}
      />
      <AuthStack.Screen name="Register" component={RegisterScreen} options={{ title: 'Регистрация' }} />
    </AuthStack.Navigator>
  );
}

function MainTabNavigator() {
  const { user } = useAuth();
  const isGod = user?.role === 'GOD';

  return (
    <MainTabs.Navigator
      screenOptions={{
        headerTitleAlign: 'center',
        tabBarActiveTintColor: '#2563eb',
      }}
    >
      <MainTabs.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{
          title: 'Лента',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="newspaper-variant-outline" size={size ?? 24} color={color} />
          ),
        }}
      />
      <MainTabs.Screen
        name="GroupsPickerTab"
        component={GroupsPickerScreen}
        options={{
          title: 'Группы',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-group-outline" size={size ?? 24} color={color} />
          ),
        }}
      />
      <MainTabs.Screen
        name="ProfilesTab"
        component={ProfilesScreen}
        options={{
          title: 'Анкеты',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="card-account-details-outline" size={size ?? 24} color={color} />
          ),
        }}
      />
      <MainTabs.Screen
        name="PrivateChatsTab"
        component={PrivateChatsListScreen}
        options={{
          title: 'Чаты',
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 22, color }} accessibilityLabel="Приватные чаты">
              🔒
            </Text>
          ),
        }}
      />
      {isGod ? (
        <MainTabs.Screen
          name="GodAllChatsTab"
          component={ChatsListScreen}
          initialParams={{ godModeAllRooms: true }}
          options={{
            title: 'Все чаты',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="eye-outline" size={size ?? 24} color={color} />
            ),
          }}
        />
      ) : null}
      <MainTabs.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{
          title: 'Профиль',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-circle-outline" size={size ?? 24} color={color} />
          ),
        }}
      />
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
      <MainStack.Screen name="InviteScreen" component={InviteScreen} options={{ title: 'Мои приглашения' }} />
      <MainStack.Screen name="NotificationScreen" component={NotificationScreen} options={{ title: 'Уведомления' }} />
      <MainStack.Screen name="CommunityChats" component={ChatsListScreen} options={{ title: 'Чаты сообщества' }} />
      <MainStack.Screen name="RulesStandalone" component={RulesScreen} options={{ title: 'Правила' }} />
      <MainStack.Screen name="CreateChat" component={CreateChatScreen} options={{ title: 'Создать чат' }} />
      <MainStack.Screen name="ChatRoom" component={ChatRoomScreen} options={{ title: 'Чат', headerBackTitle: 'Назад' }} />
      <MainStack.Screen name="ChatMembers" component={ChatMembersScreen} options={{ title: 'Участники' }} />
      <MainStack.Screen name="PrivateChatRoom" component={PrivateChatRoomScreen} options={{ title: 'Приватный чат', headerBackTitle: 'Назад' }} />
      <MainStack.Screen name="NewPrivateChat" component={NewPrivateChatScreen} options={{ title: 'Новый диалог' }} />
      <MainStack.Screen name="CreatePrivateGroup" component={CreatePrivateGroupScreen} options={{ title: 'Новая группа' }} />
      <MainStack.Screen name="PollCreate" component={PollCreateScreen} options={{ title: 'Опрос' }} />
      <MainStack.Screen name="PollResults" component={PollResultsScreen} options={{ title: 'Опрос' }} />
      <MainStack.Screen name="EventsScreen" component={EventsScreen} options={{ title: 'Мероприятия' }} />
      <MainStack.Screen name="AuditLogScreen" component={AuditLogScreen} options={{ title: 'Журнал действий' }} />
      <MainStack.Screen
        name="InviteConfirmScreen"
        component={InviteConfirmScreen}
        options={{ title: 'Подтверждение приглашения' }}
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
      <GodModeProvider>
        <NavigationContainer>
          <StatusBar style="dark" />
          <AppContent />
        </NavigationContainer>
      </GodModeProvider>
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
