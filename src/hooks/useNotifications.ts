import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { notificationsApi, NotificationItem } from "@/lib/api";
import { getNotifications, markAllRead as mockMarkAllRead, Notification as MockNotification } from "@/lib/notifications";

const USE_REAL_API = !!import.meta.env.VITE_API_URL;

export function useNotifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Array<MockNotification | NotificationItem>>([]);

  const refresh = useCallback(async () => {
    if (!user) return;

    if (USE_REAL_API) {
      try {
        const { data } = await notificationsApi.list();
        setNotifications(data);
      } catch {
        setNotifications([]);
      }
    } else {
      setNotifications(getNotifications(user.id));
    }
  }, [user]);

  useEffect(() => {
    refresh();

    if (!USE_REAL_API) {
      window.addEventListener("taskflow_notifications_updated", refresh);
      return () => window.removeEventListener("taskflow_notifications_updated", refresh);
    }

    const interval = setInterval(refresh, 30_000);
    return () => clearInterval(interval);
  }, [refresh]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markRead = async () => {
    if (!user) return;
    if (USE_REAL_API) {
      try {
        await notificationsApi.markAllRead();
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      } catch { /* ignore */ }
    } else {
      mockMarkAllRead(user.id);
    }
  };

  return { notifications, unreadCount, markRead };
}
