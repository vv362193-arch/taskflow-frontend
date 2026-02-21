import { ActivityEvent } from "./activity";

export interface Notification {
  id: string;
  userId: string;
  activityId: string;
  read: boolean;
  createdAt: string;
  // denormalized for display
  text: string;
  taskId?: string;
  projectId?: string;
  actorInitial: string;
  actorName: string;
}

const STORAGE_KEY = "taskflow_notifications";
const MAX_NOTIFS = 200;
const USE_REAL_API = !!import.meta.env.VITE_API_URL;

export function getNotifications(userId: string): Notification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all: Notification[] = raw ? JSON.parse(raw) : [];
    return all.filter((n) => n.userId === userId);
  } catch {
    return [];
  }
}

export function addNotification(notif: Omit<Notification, "id" | "createdAt" | "read">): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all: Notification[] = raw ? JSON.parse(raw) : [];
    const newN: Notification = {
      ...notif,
      id: crypto.randomUUID(),
      read: false,
      createdAt: new Date().toISOString(),
    };
    const updated = [newN, ...all].slice(0, MAX_NOTIFS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("taskflow_notifications_updated"));
  } catch {}
}

export function markAllRead(userId: string): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all: Notification[] = raw ? JSON.parse(raw) : [];
    const updated = all.map((n) => (n.userId === userId ? { ...n, read: true } : n));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("taskflow_notifications_updated"));
  } catch {}
}

/**
 * Given a new activity event, generate notifications for relevant users.
 * currentUserId: the user who caused the event (they don't get notified).
 * affectedUserIds: list of user ids who should receive a notification.
 */
export function generateNotifications(
  event: ActivityEvent,
  affectedUserIds: string[],
  currentUserId: string,
  actorName: string,
  actorInitial: string
): void {
  if (USE_REAL_API) return;

  const targets = affectedUserIds.filter((id) => id !== currentUserId);
  targets.forEach((userId) => {
    addNotification({
      userId,
      activityId: event.id,
      text: event.details,
      taskId: event.taskId,
      projectId: event.projectId,
      actorName,
      actorInitial,
    });
  });
}
