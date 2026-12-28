import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { NotificationRecord, UserPublicRecord } from '../server/types';
import {
  apiClient,
  ApiError,
  getClientSessionToken,
  resolveWebSocketUrl,
  setClientSessionToken,
  subscribeUnauthorized,
  type SystemStatusPayload,
} from '../utils/apiClient';

export type AuthStatus =
  | 'checking'
  | 'authenticated'
  | 'unauthenticated'
  | 'expired'
  | 'network_error';

interface AuthContextValue {
  user: UserPublicRecord | null;
  authStatus: AuthStatus;
  authError: string;
  systemStatus: SystemStatusPayload | null;
  loadingAuth: boolean;
  notifications: NotificationRecord[];
  unreadCount: number;
  lastWsEventAt: number;
  refreshAuth: () => Promise<void>;
  refreshSystemStatus: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string | 'all') => Promise<void>;
  setUserDirect: (user: UserPublicRecord | null, sessionToken?: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPublicRecord | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [authError, setAuthError] = useState<string>('');
  const [systemStatus, setSystemStatus] = useState<SystemStatusPayload | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastWsEventAt, setLastWsEventAt] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  const loadingAuth = authStatus === 'checking';

  const refreshSystemStatus = useCallback(async () => {
    try {
      const status = await apiClient.getSystemStatus();
      setSystemStatus(status);
    } catch {
      // keep existing if offline
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await apiClient.listNotifications();
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setAuthStatus('checking');
    setAuthError('');
    try {
      const me = await apiClient.me();
      if (me.user) {
        setUser(me.user);
        setAuthStatus('authenticated');
        setUnreadCount(me.unreadNotificationsCount || 0);
        await refreshNotifications();
      } else {
        setUser(null);
        setAuthStatus('unauthenticated');
        setNotifications([]);
        setUnreadCount(0);
      }
    } catch (err) {
      if (err instanceof ApiError && err.errorKind === 'network') {
        setAuthStatus('network_error');
        setAuthError(err.message);
      } else {
        setUser(null);
        setAuthStatus('unauthenticated');
        setNotifications([]);
        setUnreadCount(0);
      }
    }
  }, [refreshNotifications]);

  useEffect(() => {
    void refreshSystemStatus();
    void refreshAuth();
  }, [refreshSystemStatus, refreshAuth]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setUser(null);
      setAuthStatus('expired');
      setAuthError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.');
      setNotifications([]);
      setUnreadCount(0);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    if (!systemStatus) return;
    if (systemStatus.contestPreview) {
      // HTTP-only demo. Refresh notifications without keeping a socket open.
      const poll = () => { if (!document.hidden) void refreshNotifications(); };
      const interval = window.setInterval(poll, 60000);
      window.addEventListener('focus', poll);
      return () => {
        window.clearInterval(interval);
        window.removeEventListener('focus', poll);
      };
    }
    const token = getClientSessionToken();
    const wsUrl = resolveWebSocketUrl(token);
    if (!wsUrl) return;
    let active = true;

    const connect = () => {
      if (!active) return;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type?: string;
            notification?: NotificationRecord;
            unreadCount?: number;
          };
          if (msg.type === 'notification:created' && msg.notification) {
            setNotifications((prev) => [msg.notification!, ...prev.slice(0, 59)]);
            if (typeof msg.unreadCount === 'number') {
              setUnreadCount(msg.unreadCount);
            } else {
              setUnreadCount((c) => c + 1);
            }
            setLastWsEventAt(Date.now());
          } else if (msg.type === 'case:updated') {
            setLastWsEventAt(Date.now());
          } else if (msg.type === 'connected' && typeof msg.unreadCount === 'number') {
            setUnreadCount(msg.unreadCount);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (active) {
          window.setTimeout(connect, 5000);
        }
      };
    };

    connect();
    return () => {
      active = false;
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [user, systemStatus, refreshNotifications]);

  const markNotificationRead = async (id: string | 'all') => {
    const res = await apiClient.markNotificationRead(id);
    setNotifications(res.items);
    setUnreadCount(res.unreadCount);
  };

  const logout = async () => {
    try {
      await apiClient.logout();
    } catch {
      // clear state regardless
    }
    setClientSessionToken(null);
    setUser(null);
    setAuthStatus('unauthenticated');
    setAuthError('');
    setNotifications([]);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authStatus,
        authError,
        systemStatus,
        loadingAuth,
        notifications,
        unreadCount,
        lastWsEventAt,
        refreshAuth,
        refreshSystemStatus,
        refreshNotifications,
        markNotificationRead,
        setUserDirect: (nextUser, sessionToken) => {
          if (sessionToken !== undefined) {
            setClientSessionToken(sessionToken || null);
          }
          setUser(nextUser);
          if (nextUser) {
            setAuthStatus('authenticated');
            setAuthError('');
            void refreshNotifications();
          } else {
            setAuthStatus('unauthenticated');
          }
        },
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
