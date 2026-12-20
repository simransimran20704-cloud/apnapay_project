import React from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { SplashScreen } from '../screens/SplashScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { MpinSetupScreen } from '../screens/auth/MpinSetupScreen';
import { OtpVerifyScreen } from '../screens/auth/OtpVerifyScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { AddMoneyScreen } from '../screens/main/AddMoneyScreen';
import { AdminPanelScreen } from '../screens/main/AdminPanelScreen';
import { AnalyticsScreen } from '../screens/main/AnalyticsScreen';
import { AutoPayScreen } from '../screens/main/AutoPayScreen';
import { BankAccountsScreen } from '../screens/main/BankAccountsScreen';
import { BeneficiariesScreen } from '../screens/main/BeneficiariesScreen';
import { BillRemindersScreen } from '../screens/main/BillRemindersScreen';
import { NotificationsScreen } from '../screens/main/NotificationsScreen';
import { ReceiveMoneyScreen } from '../screens/main/ReceiveMoneyScreen';
import { RechargeBillsScreen } from '../screens/main/RechargeBillsScreen';
import { RequestMoneyScreen } from '../screens/main/RequestMoneyScreen';
import { ResetMpinInAppScreen } from '../screens/main/ResetMpinInAppScreen';
import { RewardsScreen } from '../screens/main/RewardsScreen';
import { SavingsGoalsScreen } from '../screens/main/SavingsGoalsScreen';
import { ScanPayScreen } from '../screens/main/ScanPayScreen';
import { ScratchCardsScreen } from '../screens/main/ScratchCardsScreen';
import { SendMoneyScreen } from '../screens/main/SendMoneyScreen';
import { SpinWinScreen } from '../screens/main/SpinWinScreen';
import { SplitBillScreen } from '../screens/main/SplitBillScreen';
import { StatementsScreen } from '../screens/main/StatementsScreen';
import { SupportDisputesScreen } from '../screens/main/SupportDisputesScreen';
import { TransactionDetailScreen } from '../screens/main/TransactionDetailScreen';
import { WalletScreen } from '../screens/main/WalletScreen';
import { COLORS } from '../theme/tokens';
import { MainTabs } from './MainTabs';
import { AppStackParamList, AuthStackParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();

const ApnyPayNavTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: COLORS.background,
    card: COLORS.card,
    text: COLORS.primaryText,
    primary: COLORS.primaryBrown,
    border: COLORS.border,
  },
};

export const RootNavigator: React.FC = () => {
  const { initializing, isAuthenticated } = useAuth();

  if (initializing) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer theme={ApnyPayNavTheme}>
      {isAuthenticated ? (
        <AppStack.Navigator screenOptions={{ headerShown: false }}>
          <AppStack.Screen name="Tabs" component={MainTabs} />
          <AppStack.Screen name="Wallet" component={WalletScreen} />
          <AppStack.Screen name="AddMoney" component={AddMoneyScreen} />
          <AppStack.Screen name="SendMoney" component={SendMoneyScreen} />
          <AppStack.Screen name="TransactionDetail" component={TransactionDetailScreen} />
          <AppStack.Screen name="RequestMoney" component={RequestMoneyScreen} />
          <AppStack.Screen name="BankAccounts" component={BankAccountsScreen} />
          <AppStack.Screen name="Notifications" component={NotificationsScreen} />
          <AppStack.Screen name="ResetMpinInApp" component={ResetMpinInAppScreen} />
          <AppStack.Screen name="ReceiveMoney" component={ReceiveMoneyScreen} />
          <AppStack.Screen name="ScanPay" component={ScanPayScreen} />
          <AppStack.Screen name="RechargeBills" component={RechargeBillsScreen} />
          <AppStack.Screen name="AutoPay" component={AutoPayScreen} />
          <AppStack.Screen name="SplitBill" component={SplitBillScreen} />
          <AppStack.Screen name="Rewards" component={RewardsScreen} />
          <AppStack.Screen name="SpinWin" component={SpinWinScreen} />
          <AppStack.Screen name="ScratchCards" component={ScratchCardsScreen} />
          <AppStack.Screen name="Analytics" component={AnalyticsScreen} />
          <AppStack.Screen name="SupportDisputes" component={SupportDisputesScreen} />
          <AppStack.Screen name="Beneficiaries" component={BeneficiariesScreen} />
          <AppStack.Screen name="SavingsGoals" component={SavingsGoalsScreen} />
          <AppStack.Screen name="BillReminders" component={BillRemindersScreen} />
          <AppStack.Screen name="Statements" component={StatementsScreen} />
          <AppStack.Screen name="AdminPanel" component={AdminPanelScreen} />
        </AppStack.Navigator>
      ) : (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
          <AuthStack.Screen name="OtpVerify" component={OtpVerifyScreen} />
          <AuthStack.Screen name="MpinSetup" component={MpinSetupScreen} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
  );
};
