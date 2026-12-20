import AsyncStorage from '@react-native-async-storage/async-storage';

export interface DemoBankAccount {
  id: string;
  bankName: string;
  last4: string;
  ifsc: string;
  accountType: 'SAVINGS' | 'CURRENT';
  isPrimary: boolean;
  createdAt: string;
}

export interface SimulatedMoneyRequest {
  id: string;
  fromMobile: string;
  amount: number;
  note: string;
  status: 'PENDING' | 'SETTLED_DEMO' | 'CANCELLED';
  createdAt: string;
}

export interface AppNotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'TXN' | 'SECURITY' | 'REQUEST' | 'SYSTEM';
  read: boolean;
  createdAt: string;
}

export interface SavedBeneficiary {
  id: string;
  name: string;
  mobileNumber: string;
  createdAt: string;
}

export interface AutopayMandate {
  id: string;
  title: string;
  billerTarget: string;
  amount: number;
  frequency: 'WEEKLY' | 'MONTHLY';
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
  lastPaidAt?: string;
  createdAt: string;
}

export interface GroupSplitExpense {
  id: string;
  title: string;
  totalAmount: number;
  perShare: number;
  members: { mobile: string; name: string; settled: boolean }[];
  createdAt: string;
}

export interface SupportTicketItem {
  id: string;
  transactionId?: string;
  category: string;
  description: string;
  status: 'OPEN_DEMO' | 'RESOLVED_DEMO';
  createdAt: string;
}

export interface SavingsGoalItem {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  createdAt: string;
}

export interface BillReminderItem {
  id: string;
  title: string;
  category: 'Mobile' | 'Electricity' | 'DTH' | 'Broadband' | 'Rent';
  amount: number;
  dueDate: string;
  paid: boolean;
  createdAt: string;
}

function keyFor(prefix: string, ownerId: string): string {
  return `${prefix}_${ownerId || 'guest'}`;
}

export const localStore = {
  async getDemoBanks(ownerId: string): Promise<DemoBankAccount[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_demo_banks_v1', ownerId));
      return raw ? (JSON.parse(raw) as DemoBankAccount[]) : [];
    } catch {
      return [];
    }
  },
  async saveDemoBanks(ownerId: string, banks: DemoBankAccount[]): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_demo_banks_v1', ownerId), JSON.stringify(banks));
  },

  async getMoneyRequests(ownerId: string): Promise<SimulatedMoneyRequest[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_money_requests_v1', ownerId));
      return raw ? (JSON.parse(raw) as SimulatedMoneyRequest[]) : [];
    } catch {
      return [];
    }
  },
  async saveMoneyRequests(ownerId: string, items: SimulatedMoneyRequest[]): Promise<void> {
    await AsyncStorage.setItem(
      keyFor('apnypay_money_requests_v1', ownerId),
      JSON.stringify(items)
    );
  },

  async getNotifications(ownerId: string): Promise<AppNotificationItem[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_notifications_v1', ownerId));
      return raw ? (JSON.parse(raw) as AppNotificationItem[]) : [];
    } catch {
      return [];
    }
  },
  async saveNotifications(ownerId: string, items: AppNotificationItem[]): Promise<void> {
    await AsyncStorage.setItem(
      keyFor('apnypay_notifications_v1', ownerId),
      JSON.stringify(items.slice(0, 60))
    );
  },

  async getBeneficiaries(ownerId: string): Promise<SavedBeneficiary[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_beneficiaries_v1', ownerId));
      return raw ? (JSON.parse(raw) as SavedBeneficiary[]) : [];
    } catch {
      return [];
    }
  },
  async saveBeneficiaries(ownerId: string, items: SavedBeneficiary[]): Promise<void> {
    await AsyncStorage.setItem(
      keyFor('apnypay_beneficiaries_v1', ownerId),
      JSON.stringify(items.slice(0, 30))
    );
  },

  async getAutopayMandates(ownerId: string): Promise<AutopayMandate[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_autopay_v1', ownerId));
      return raw ? (JSON.parse(raw) as AutopayMandate[]) : [];
    } catch {
      return [];
    }
  },
  async saveAutopayMandates(ownerId: string, items: AutopayMandate[]): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_autopay_v1', ownerId), JSON.stringify(items));
  },

  async getSplitExpenses(ownerId: string): Promise<GroupSplitExpense[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_splits_v1', ownerId));
      return raw ? (JSON.parse(raw) as GroupSplitExpense[]) : [];
    } catch {
      return [];
    }
  },
  async saveSplitExpenses(ownerId: string, items: GroupSplitExpense[]): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_splits_v1', ownerId), JSON.stringify(items));
  },

  async getClaimedRewards(ownerId: string): Promise<string[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_claimed_rewards_v1', ownerId));
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  },
  async saveClaimedRewards(ownerId: string, ids: string[]): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_claimed_rewards_v1', ownerId), JSON.stringify(ids));
  },

  async getMonthlyBudget(ownerId: string): Promise<number> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_budget_v1', ownerId));
      return raw ? Number(raw) || 15000 : 15000;
    } catch {
      return 15000;
    }
  },
  async saveMonthlyBudget(ownerId: string, limit: number): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_budget_v1', ownerId), String(limit));
  },

  async getSupportTickets(ownerId: string): Promise<SupportTicketItem[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_support_tickets_v1', ownerId));
      return raw ? (JSON.parse(raw) as SupportTicketItem[]) : [];
    } catch {
      return [];
    }
  },
  async saveSupportTickets(ownerId: string, items: SupportTicketItem[]): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_support_tickets_v1', ownerId), JSON.stringify(items));
  },

  async getSavingsGoals(ownerId: string): Promise<SavingsGoalItem[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_savings_goals_v1', ownerId));
      return raw ? (JSON.parse(raw) as SavingsGoalItem[]) : [];
    } catch {
      return [];
    }
  },
  async saveSavingsGoals(ownerId: string, items: SavingsGoalItem[]): Promise<void> {
    await AsyncStorage.setItem(keyFor('apnypay_savings_goals_v1', ownerId), JSON.stringify(items));
  },

  async getBillReminders(ownerId: string): Promise<BillReminderItem[]> {
    try {
      const raw = await AsyncStorage.getItem(keyFor('apnypay_bill_reminders_v1', ownerId));
      return raw ? (JSON.parse(raw) as BillReminderItem[]) : [];
    } catch {
      return [];
    }
  },
  async saveBillReminders(ownerId: string, items: BillReminderItem[]): Promise<void> {
    await AsyncStorage.setItem(
      keyFor('apnypay_bill_reminders_v1', ownerId),
      JSON.stringify(items)
    );
  },
};
