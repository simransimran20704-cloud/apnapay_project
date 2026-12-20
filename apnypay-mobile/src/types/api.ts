export type ApiStatus = 'SUCCESS' | 'ERROR';

export interface ApiEnvelope<T = unknown> {
  status: ApiStatus;
  message: string;
  data: T;
}

export type OtpPurpose = 'LOGIN' | 'SIGNUP' | 'RESET_MPIN';

export interface CheckAccountData {
  email?: string;
  mobileNumber?: string;
  emailRegistered: boolean;
  mobileRegistered: boolean;
  registered: boolean;
  hasMpin: boolean;
}

export interface SendOtpData {
  email: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  providerMode: 'SMTP' | 'MOCK_DEV' | string;
}

export interface AuthSessionData {
  setupToken?: string;
  requiresMpinSetup?: boolean;
  isNewUser?: boolean;
  fullName?: string | null;
  mobileNumber: string | null;
  email: string | null;
  role: string;
  token?: string;
  refreshToken?: string;
  sessionId?: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface GoogleConfigData {
  enabled: boolean;
  webClientId: string;
  androidClientId: string;
  iosClientId: string;
}

export interface StoredAuthSession {
  token: string;
  refreshToken: string | null;
  sessionId: string | null;
  mobileNumber: string;
  email: string | null;
  role: string;
  tokenType: string;
}

export interface CustomerProfile {
  customerId: string;
  name: string;
  mobile: string;
  email: string;
  status: string;
  createdAt?: string;
}

export interface WalletBalanceData {
  customerId: string;
  balance: number;
  currency: string;
}

export interface TransactionRecord {
  transactionId: string;
  type: 'CREDIT' | 'DEBIT' | string;
  amount: number;
  with: string;
  remarks: string;
  status: 'SUCCESS' | 'PENDING' | 'FAILED' | string;
  channel: 'P2P' | 'DEMO_TOPUP' | 'BANK_SIM' | 'BILL_SIM' | 'REFUND' | string;
  riskScore: number;
  refunded: boolean;
  timestamp: string;
}

export interface TransactionHistoryData {
  transactions: TransactionRecord[];
  totalTransactions: number;
}

export interface SendMoneyResponseData {
  transactionId: string;
  amount: number;
  status: string;
  channel: string;
  balanceAfter: number;
  riskScore: number;
}

export interface TopUpResponseData {
  transactionId: string;
  amount: number;
  newBalance: number;
  channel: string;
}

export interface ActiveSessionItem {
  sessionId: string;
  deviceInfo: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface WalletLimitsData {
  dailyLimit: number;
  platformMaxDailyLimit: number;
  monthlyBudget: number;
  spentToday: number;
}

export interface DisputeTicketData {
  id: string;
  customerId: string;
  transactionId?: string | null;
  category: string;
  description: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED' | string;
  resolutionNote?: string | null;
  resolvedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserItem {
  id: number;
  mobileNumber: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
}

export interface FlaggedTxnItem {
  id: string;
  senderId: string;
  receiverId: string;
  amount: number;
  status: string;
  channel: string;
  riskScore: number;
  riskFlags: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorMobile: string;
  targetMobile: string;
  action: string;
  outcome: string;
  ipAddress: string;
  details: string;
  createdAt: string;
}

export interface SpinSliceData {
  index: number;
  rewardType: 'POINTS' | 'COUPON' | 'CASHBACK_DEMO' | string;
  rewardTitle: string;
  rewardValue: number;
  couponCode?: string | null;
}

export interface SpinRecordData {
  id: string;
  customerId: string;
  spinDate: string;
  rewardType: string;
  rewardTitle: string;
  rewardValue: number;
  couponCode?: string | null;
  sliceIndex: number;
  createdAt: string;
}

export interface SpinStatusData {
  canSpinToday: boolean;
  nextSpinDate: string;
  todaySpin?: SpinRecordData | null;
  slices: SpinSliceData[];
  history: SpinRecordData[];
  totalSpinPoints: number;
}

export interface ScratchCardData {
  id: string;
  sourceTxnId: string;
  scratched: boolean;
  rewardType: 'LOCKED' | 'POINTS' | 'COUPON' | 'CASHBACK_DEMO' | 'BETTER_LUCK' | string;
  rewardTitle: string;
  rewardValue: number;
  couponCode?: string | null;
  createdAt: string;
  scratchedAt?: string | null;
}

export interface ScratchCardsResponse {
  cards: ScratchCardData[];
  unscratchedCount: number;
  totalScratchPoints: number;
  vouchersUnlocked: number;
}
