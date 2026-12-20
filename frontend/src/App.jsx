import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WalletProvider } from './context/WalletContext';
import { NotificationProvider } from './context/NotificationContext';
import { AppProvider } from './context/AppContext';

// ApnyPay Shell & Dashboard
import { PayEaseSidebar } from './components/PayEase/PayEaseSidebar';
import { PayEaseTopNavbar } from './components/PayEase/PayEaseTopNavbar';
import { PayEaseMobileNav } from './components/PayEase/PayEaseMobileNav';
import { PayEaseDashboard } from './components/PayEase/PayEaseDashboard';

// ApnyPay Dedicated Pages
import { AuthPage } from './components/PayEase/pages/AuthPage';
import { WalletPage } from './components/PayEase/pages/WalletPage';
import { SendMoneyPage } from './components/PayEase/pages/SendMoneyPage';
import { ReceiveMoneyPage } from './components/PayEase/pages/ReceiveMoneyPage';
import { BankAccountsPage } from './components/PayEase/pages/BankAccountsPage';
import { BankTransferPage } from './components/PayEase/pages/BankTransferPage';
import { TransactionHistoryPage } from './components/PayEase/pages/TransactionHistoryPage';
import { ProfilePage } from './components/PayEase/pages/ProfilePage';
import { SettingsPage } from './components/PayEase/pages/SettingsPage';
import {
  RequestMoneyPage,
  ScanPayPage,
  RechargeBillsPage,
  AnalyticsPage,
} from './components/PayEase/pages/FeatureWorkspacePages';

// Reused Modals & Suites
import { TopUpModal } from './components/Modals/TopUpModal';
import { ReceiptModal } from './components/Modals/ReceiptModal';
import { SmartNotificationsModal } from './components/Features/SmartNotificationsModal';
import { AiFinanceAssistantModal } from './components/Features/AiFinanceAssistantModal';
import { AllFeaturesHubModal } from './components/Features/AllFeaturesHubModal';
import { AiSmartHubModal } from './components/Features/AiSmartHubModal';
import { SocialFinanceModal } from './components/Features/SocialFinanceModal';
import { SecurityPrivacyHubModal } from './components/Features/SecurityPrivacyHubModal';
import { PaymentReliabilityModal } from './components/Features/PaymentReliabilityModal';
import { DisputesRefundsModal } from './components/Features/DisputesRefundsModal';
import { MerchantGrowthModal } from './components/Features/MerchantGrowthModal';
import { DeveloperPlatformModal } from './components/Features/DeveloperPlatformModal';
import { AdminGovernanceModal } from './components/Features/AdminGovernanceModal';

const PROTECTED_VIEWS = [
  'dashboard',
  'send',
  'request',
  'scan',
  'receive',
  'wallet',
  'banks',
  'bank-transfer',
  'history',
  'bills',
  'analytics',
  'profile',
  'settings',
];

function getViewFromHash() {
  if (typeof window === 'undefined') return 'dashboard';
  const slug = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  return PROTECTED_VIEWS.includes(slug) ? slug : 'dashboard';
}

function PayEaseAppContent() {
  const { isAuthenticated, loading } = useAuth();

  const [activeView, setActiveView] = useState(() => getViewFromHash());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefilledMobile, setPrefilledMobile] = useState('');

  // Reusable Overlay Modals
  const [showTopUp, setShowTopUp] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAiAssistant, setShowAiAssistant] = useState(false);

  // 50+ Innovation Suite Modals
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [showAiSmartHub, setShowAiSmartHub] = useState(false);
  const [showSocialFinance, setShowSocialFinance] = useState(false);
  const [showSecurityPrivacyHub, setShowSecurityPrivacyHub] = useState(false);
  const [showPaymentReliability, setShowPaymentReliability] = useState(false);
  const [showDisputesRefunds, setShowDisputesRefunds] = useState(false);
  const [showMerchantGrowth, setShowMerchantGrowth] = useState(false);
  const [showDeveloperPlatform, setShowDeveloperPlatform] = useState(false);
  const [showAdminGovernance, setShowAdminGovernance] = useState(false);

  // Enforce protected routes & redirect rules
  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    const hash = window.location.hash;

    if (!isAuthenticated) {
      setActiveView('dashboard');
      setMobileMenuOpen(false);
      // Only allow #/login, #/signup, or #/otp-verify (guarded internally by AuthPage)
      if (hash !== '#/login' && hash !== '#/signup' && hash !== '#/otp-verify') {
        window.location.hash = '#/login';
      }
    } else {
      // Redirect authenticated users off auth routes onto #/dashboard
      if (!hash || hash === '#/' || hash === '#/login' || hash === '#/signup' || hash === '#/otp-verify') {
        setActiveView('dashboard');
        window.location.hash = '#/dashboard';
      }
    }
  }, [isAuthenticated, loading]);

  // Listen to browser hash / back-forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleHashChange = () => {
      const hash = window.location.hash;
      const slug = hash.replace(/^#\/?/, '').toLowerCase();
      if (!isAuthenticated) {
        if (PROTECTED_VIEWS.includes(slug) || !slug) {
          window.location.hash = '#/login';
        }
        return;
      }
      if (PROTECTED_VIEWS.includes(slug)) {
        setActiveView(slug);
      } else if (slug === 'login' || slug === 'signup' || slug === 'otp-verify') {
        setActiveView('dashboard');
        window.location.hash = '#/dashboard';
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [isAuthenticated]);

  const navigateTo = useCallback(
    (view) => {
      if (!isAuthenticated) {
        window.location.hash = '#/login';
        return;
      }
      const target = PROTECTED_VIEWS.includes(view) ? view : 'dashboard';
      setActiveView(target);
      if (typeof window !== 'undefined') {
        window.location.hash = `#/${target}`;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isAuthenticated]
  );

  const handlePrefillSend = (mobile) => {
    setPrefilledMobile(mobile);
    navigateTo('send');
  };

  const handleLaunchSuite = (suiteName) => {
    if (suiteName === 'ai_smart') setShowAiSmartHub(true);
    else if (suiteName === 'social') setShowSocialFinance(true);
    else if (suiteName === 'security') setShowSecurityPrivacyHub(true);
    else if (suiteName === 'reliability') setShowPaymentReliability(true);
    else if (suiteName === 'disputes') setShowDisputesRefunds(true);
    else if (suiteName === 'merchant') setShowMerchantGrowth(true);
    else if (suiteName === 'developer') setShowDeveloperPlatform(true);
    else if (suiteName === 'admin') setShowAdminGovernance(true);
    else setShowAllFeatures(true);
  };

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  return (
    <div className="min-h-screen bg-[var(--pe-bg)] text-[var(--pe-text)]">
      {/* Fixed Left Sidebar & Mobile Slide-Over */}
      <PayEaseSidebar
        activeView={activeView}
        onNavigate={navigateTo}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenAllFeatures={() => setShowAllFeatures(true)}
        onLaunchSuite={handleLaunchSuite}
      />

      {/* Right Workspace Column */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        <PayEaseTopNavbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={navigateTo}
          onOpenNotifications={() => setShowNotifications(true)}
          onSelectTransaction={(tx) => setSelectedReceipt(tx)}
          onOpenAiAssistant={() => setShowAiAssistant(true)}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {activeView === 'dashboard' && (
            <PayEaseDashboard
              onNavigate={navigateTo}
              onOpenTopUp={() => setShowTopUp(true)}
              onSelectTransaction={(tx) => setSelectedReceipt(tx)}
              onOpenNotifications={() => setShowNotifications(true)}
              onLaunchSuite={handleLaunchSuite}
            />
          )}

          {activeView === 'send' && (
            <SendMoneyPage
              prefilledMobile={prefilledMobile}
              onSuccessReceipt={(receipt) => setSelectedReceipt(receipt)}
              onNavigate={navigateTo}
            />
          )}

          {activeView === 'request' && <RequestMoneyPage />}

          {activeView === 'scan' && <ScanPayPage onPrefillSend={handlePrefillSend} />}

          {activeView === 'receive' && <ReceiveMoneyPage onNavigate={navigateTo} />}

          {activeView === 'wallet' && (
            <WalletPage
              onNavigate={navigateTo}
              onSuccessReceipt={(receipt) => setSelectedReceipt(receipt)}
            />
          )}

          {activeView === 'banks' && <BankAccountsPage onNavigate={navigateTo} />}

          {activeView === 'bank-transfer' && (
            <BankTransferPage onSuccessReceipt={(receipt) => setSelectedReceipt(receipt)} />
          )}

          {activeView === 'history' && (
            <TransactionHistoryPage onSelectTransaction={(tx) => setSelectedReceipt(tx)} />
          )}

          {activeView === 'bills' && (
            <RechargeBillsPage onSuccessReceipt={(receipt) => setSelectedReceipt(receipt)} />
          )}

          {activeView === 'analytics' && <AnalyticsPage />}

          {activeView === 'profile' && <ProfilePage onNavigate={navigateTo} />}

          {activeView === 'settings' && (
            <SettingsPage onOpenAllFeatures={() => setShowAllFeatures(true)} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Quick Nav */}
      <PayEaseMobileNav activeView={activeView} onNavigate={navigateTo} />

      {/* Quick Top-Up & Receipt Overlays */}
      <TopUpModal
        isOpen={showTopUp}
        onClose={() => setShowTopUp(false)}
        onSuccessReceipt={(receipt) => setSelectedReceipt(receipt)}
      />

      <ReceiptModal transaction={selectedReceipt} onClose={() => setSelectedReceipt(null)} />

      <SmartNotificationsModal
        isOpen={showNotifications}
        onClose={() => setShowNotifications(false)}
        onOpenTopUp={() => {
          setShowNotifications(false);
          setShowTopUp(true);
        }}
      />

      <AiFinanceAssistantModal
        isOpen={showAiAssistant}
        onClose={() => setShowAiAssistant(false)}
      />

      {/* Existing 50+ Innovation Hub & Suites */}
      <AllFeaturesHubModal
        isOpen={showAllFeatures}
        onClose={() => setShowAllFeatures(false)}
        onLaunchSuite={handleLaunchSuite}
      />
      <AiSmartHubModal isOpen={showAiSmartHub} onClose={() => setShowAiSmartHub(false)} />
      <SocialFinanceModal isOpen={showSocialFinance} onClose={() => setShowSocialFinance(false)} />
      <SecurityPrivacyHubModal
        isOpen={showSecurityPrivacyHub}
        onClose={() => setShowSecurityPrivacyHub(false)}
      />
      <PaymentReliabilityModal
        isOpen={showPaymentReliability}
        onClose={() => setShowPaymentReliability(false)}
      />
      <DisputesRefundsModal
        isOpen={showDisputesRefunds}
        onClose={() => setShowDisputesRefunds(false)}
      />
      <MerchantGrowthModal
        isOpen={showMerchantGrowth}
        onClose={() => setShowMerchantGrowth(false)}
      />
      <DeveloperPlatformModal
        isOpen={showDeveloperPlatform}
        onClose={() => setShowDeveloperPlatform(false)}
      />
      <AdminGovernanceModal
        isOpen={showAdminGovernance}
        onClose={() => setShowAdminGovernance(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WalletProvider>
        <NotificationProvider>
          <AppProvider>
            <PayEaseAppContent />
          </AppProvider>
        </NotificationProvider>
      </WalletProvider>
    </AuthProvider>
  );
}
