import React from 'react';
import { LayoutDashboard, History, ScanLine, Wallet, User } from 'lucide-react';

export const PayEaseMobileNav = ({ activeView, onNavigate }) => {
  const items = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'history', label: 'History', icon: History },
    { id: 'scan', label: 'Scan', icon: ScanLine, center: true },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-[#FFFFFF]/95 dark:bg-[#2B241E]/95 backdrop-blur-lg border-t border-[#E5E0D5] dark:border-[#463B32] px-2 py-1.5">
      <div className="max-w-md mx-auto flex items-center justify-around">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          if (item.center) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="relative -top-4 flex flex-col items-center cursor-pointer"
                aria-label="Scan and Pay"
              >
                <div className="w-12 h-12 rounded-full bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] shadow-lg shadow-[#756052]/25 border-4 border-[#FFFFFF] dark:border-[#2B241E] flex items-center justify-center transition">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-semibold text-[#343126] dark:text-[#F8F7F1] mt-0.5">
                  {item.label}
                </span>
              </button>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition cursor-pointer ${
                isActive
                  ? 'text-[#756052] dark:text-[#B1C77A] font-bold'
                  : 'text-[#82796D] dark:text-[#C8BFB3] hover:text-[#343126] dark:hover:text-[#F8F7F1]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px]">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
