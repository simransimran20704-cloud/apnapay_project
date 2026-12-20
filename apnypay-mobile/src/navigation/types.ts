import { NavigatorScreenParams } from '@react-navigation/native';
import { OtpPurpose, TransactionRecord } from '../types/api';

export type AuthStackParamList = {
  Login: { prefilledEmail?: string; infoMessage?: string } | undefined;
  Register: undefined;
  OtpVerify: {
    email: string;
    mobileNumber?: string;
    fullName?: string;
    purpose: OtpPurpose;
    providerMode?: string;
    cooldownSeconds?: number;
  };
  MpinSetup: {
    email: string;
    mobileNumber?: string | null;
    fullName?: string | null;
    setupToken: string;
    mode: 'SIGNUP' | 'RESET_MPIN' | 'GOOGLE_SETUP';
  };
};

export type MainTabParamList = {
  HomeTab: undefined;
  RewardsTab: undefined;
  ScanTab: undefined;
  HistoryTab: undefined;
  ProfileTab: undefined;
};

export type AppStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Wallet: undefined;
  AddMoney: { presetAmount?: number; presetSource?: string } | undefined;
  SendMoney:
    | { prefilledMobile?: string; prefilledAmount?: string; initialMode?: 'P2P' | 'BANK_SIM' }
    | undefined;
  TransactionDetail: { transaction: TransactionRecord };
  RequestMoney: undefined;
  BankAccounts: undefined;
  Notifications: undefined;
  ResetMpinInApp: undefined;
  ReceiveMoney: undefined;
  ScanPay: undefined;
  RechargeBills: undefined;
  AutoPay: undefined;
  SplitBill: undefined;
  Rewards: undefined;
  SpinWin: undefined;
  ScratchCards: undefined;
  Analytics: undefined;
  SupportDisputes: { preselectedTxnId?: string } | undefined;
  Beneficiaries: undefined;
  SavingsGoals: undefined;
  BillReminders: undefined;
  Statements: undefined;
  AdminPanel: undefined;
};
