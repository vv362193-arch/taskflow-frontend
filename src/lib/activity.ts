export type ActivityAction =
  | "task_created"
  | "task_moved"
  | "task_assigned"
  | "task_completed"
  | "comment_added"
  | "member_invited"
  | "subtask_completed";

export interface ActivityEvent {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  userInitial: string;
  action: ActivityAction;
  details: string;
  taskId?: string;
  taskTitle?: string;
  createdAt: string;
}

const STORAGE_KEY = "taskflow_activity";
const MAX_EVENTS = 500;
const USE_REAL_API = !!import.meta.env.VITE_API_URL;

export function getActivities(): ActivityEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addActivity(event: Omit<ActivityEvent, "id" | "createdAt">): ActivityEvent {
  const newEvent: ActivityEvent = {
    ...event,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  if (USE_REAL_API) return newEvent;

  const activities = getActivities();
  const updated = [newEvent, ...activities].slice(0, MAX_EVENTS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent("taskflow_activity_updated"));
  return newEvent;
}

export function getActivitiesForTask(taskId: string): ActivityEvent[] {
  return getActivities().filter((a) => a.taskId === taskId);
}

export function getActivitiesForProject(projectId: string): ActivityEvent[] {
  return getActivities().filter((a) => a.projectId === projectId);
}
