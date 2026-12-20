import React from 'react';
import {
  LayoutDashboard,
  Send,
  ArrowDownLeft,
  ScanLine,
  Wallet,
  Building2,
  History,
  Receipt,
  PieChart,
  User,
  Settings,
  LogOut,
  Sparkles,
  Landmark,
  QrCode,
  Users,
  Gift,
  HelpCircle,
  X,
} from 'lucide-react';
import { PayEaseLogo } from './PayEaseLogo';
import { useAuth } from '../../context/AuthContext';

export const PayEaseSidebar = ({
  activeView,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  onOpenAllFeatures,
  onLaunchSuite,
}) => {
  const { logoutUser } = useAuth();

  const navGroups = [
    {
      title: 'Overview & Payments',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'send', label: 'Send Money', icon: Send },
        { id: 'request', label: 'Request Money', icon: ArrowDownLeft },
        { id: 'scan', label: 'Scan & Pay', icon: ScanLine },
        { id: 'receive', label: 'My QR / Receive', icon: QrCode },
      ],
    },
    {
      title: 'Accounts & Ledger',
      items: [
        { id: 'wallet', label: 'My Wallet', icon: Wallet },
        { id: 'banks', label: 'Bank Accounts', icon: Building2 },
        { id: 'bank-transfer', label: 'Bank Transfer', icon: Landmark },
        { id: 'history', label: 'Transaction History', icon: History },
      ],
    },
    {
      title: 'Bills & Services',
      items: [
        { id: 'bills', label: 'Recharge & Bills', icon: Receipt },
        { id: 'analytics', label: 'Spending Analytics', icon: PieChart },
        ...(onLaunchSuite
          ? [
              { id: 'suite:social', label: 'Split & Goals', icon: Users, suite: 'social' },
              { id: 'suite:merchant', label: 'Rewards & Offers', icon: Gift, suite: 'merchant' },
              { id: 'suite:disputes', label: 'Help & Disputes', icon: HelpCircle, suite: 'disputes' },
            ]
          : []),
      ],
    },
    {
      title: 'Account',
      items: [
        { id: 'profile', label: 'Profile', icon: User },
        { id: 'settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const handleSelect = (itemOrId) => {
    if (typeof itemOrId === 'object' && itemOrId?.suite && onLaunchSuite) {
      onLaunchSuite(itemOrId.suite);
      if (onCloseMobile) onCloseMobile();
      return;
    }
    const id = typeof itemOrId === 'string' ? itemOrId : itemOrId.id;
    onNavigate(id);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-[#756052] dark:bg-[#2B241E] border-r border-[#A9876D]/40 dark:border-[#463B32] select-none text-[#F8F7F1]">
      {/* Header / Brand */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/15 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="text-left cursor-pointer focus:outline-none"
        >
          <PayEaseLogo size="md" showTagline inverted />
        </button>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-[#E6E8C7] hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E6E8C7]/75">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#B1C77A] text-[#343126] font-bold shadow-sm'
                        : 'text-[#F8F7F1]/90 font-medium hover:bg-[#A9876D]/35 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#343126]' : 'text-[#E6E8C7]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Existing Innovation Directory Access */}
        {onOpenAllFeatures && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                onOpenAllFeatures();
                if (onCloseMobile) onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#A9876D]/35 hover:bg-[#A9876D]/55 border border-[#E6E8C7]/30 text-[#F8F7F1] transition text-xs font-semibold cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#B1C77A]" />
                <span>All Features</span>
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#B1C77A] text-[#343126] font-bold">
                ALL
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Logout Action */}
      <div className="p-3.5 border-t border-white/15 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
            logoutUser();
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-[#F8F7F1] bg-black/15 hover:bg-rose-700/80 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0 text-[#E6E8C7]" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 z-30">
        {sidebarBody}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#343126]/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};
