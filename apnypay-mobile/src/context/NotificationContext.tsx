import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppNotificationItem, localStore } from '../storage/localStore';
import { useAuth } from './AuthContext';

interface NotificationContextValue {
  notifications: AppNotificationItem[];
  unreadCount: number;
  addNotification: (item: Omit<AppNotificationItem, 'id' | 'read' | 'createdAt'>) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  clearAll: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, isAuthenticated } = useAuth();
  const ownerId = session?.mobileNumber || 'guest';

  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setNotifications([]);
      return;
    }
    (async () => {
      const saved = await localStore.getNotifications(ownerId);
      if (!active) return;
      if (saved.length === 0) {
        const welcome: AppNotificationItem = {
          id: `notif_${Date.now()}`,
          title: 'Welcome to ApnyPay Mobile',
          message: 'Your session is secured via Expo SecureStore and API Gateway.',
          category: 'SYSTEM',
          read: false,
          createdAt: new Date().toISOString(),
        };
        await localStore.saveNotifications(ownerId, [welcome]);
        if (active) setNotifications([welcome]);
      } else {
        setNotifications(saved);
      }
    })();
    return () => {
      active = false;
    };
  }, [isAuthenticated, ownerId]);

  const addNotification = useCallback(
    async (item: Omit<AppNotificationItem, 'id' | 'read' | 'createdAt'>) => {
      const nextItem: AppNotificationItem = {
        ...item,
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => {
        const updated = [nextItem, ...prev].slice(0, 60);
        localStore.saveNotifications(ownerId, updated).catch(() => {});
        return updated;
      });
    },
    [ownerId]
  );

  const markRead = useCallback(
    async (id: string) => {
      setNotifications((prev) => {
        const updated = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
        localStore.saveNotifications(ownerId, updated).catch(() => {});
        return updated;
      });
    },
    [ownerId]
  );

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, read: true }));
      localStore.saveNotifications(ownerId, updated).catch(() => {});
      return updated;
    });
  }, [ownerId]);

  const clearAll = useCallback(async () => {
    setNotifications([]);
    await localStore.saveNotifications(ownerId, []);
  }, [ownerId]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        addNotification,
        markRead,
        markAllRead,
        clearAll,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
