import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import {
  mockAuthApi,
  mockProjectsApi,
  mockTasksApi,
  mockDashboardApi,
  mockAnalyticsApi,
  mockCommentsApi,
} from "./mockApi";

const API_URL = import.meta.env.VITE_API_URL;
const USE_MOCK = !API_URL;

const api = axios.create({
  baseURL: API_URL || "http://localhost:3000",
  withCredentials: true,
});

// ─── Request interceptor: attach token ──────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("taskflow_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Response interceptor: 401 → refresh → retry ───────────────────────────
let isRefreshing = false;
let refreshQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null) {
  refreshQueue.forEach((p) => {
    if (error) p.reject(error);
    else p.resolve(token!);
  });
  refreshQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status !== 401 || original._retry || original.url === "/auth/refresh") {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        refreshQueue.push({ resolve, reject });
      }).then((token) => {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const { data } = await api.post<{ token: string }>("/auth/refresh");
      const newToken = data.token;
      localStorage.setItem("taskflow_token", newToken);
      original.headers.Authorization = `Bearer ${newToken}`;
      processQueue(null, newToken);
      return api(original);
    } catch (refreshError) {
      processQueue(refreshError, null);
      localStorage.removeItem("taskflow_token");
      window.location.href = "/login";
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default api;

// ─── Auth ───────────────────────────────────────────────────────────────────
export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export const authApi = USE_MOCK
  ? mockAuthApi
  : {
      register: (data: { name: string; email: string; password: string }) =>
        api.post<{ token: string; user: AuthUser }>("/auth/register", data),
      login: (data: { email: string; password: string }) =>
        api.post<{ token: string; user: AuthUser }>("/auth/login", data),
      me: () => api.get<{ user: AuthUser }>("/auth/me"),
      updateProfile: (data: { name?: string; email?: string; currentPassword?: string; newPassword?: string }) =>
        api.patch<{ user: AuthUser }>("/auth/me", data),
      deleteAccount: (data: { password: string; confirmation: string }) =>
        api.delete("/auth/me", { data }),
      logout: () => api.post("/auth/logout"),
    };

// ─── Projects ───────────────────────────────────────────────────────────────
export type ProjectColor = "indigo" | "emerald" | "amber" | "red" | "pink" | "cyan";

export interface Project {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  created_at: string;
  deadline?: string | null;
  color?: ProjectColor;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role: string;
  joined_at: string;
  profile?: { id: string; name: string; email: string };
}

export type MemberRole = "owner" | "admin" | "responsible" | "worker";

export const projectsApi = USE_MOCK
  ? mockProjectsApi
  : {
      list: () => api.get<Project[]>("/projects"),
      create: (data: { name: string; description: string; owner_id: string; color?: ProjectColor; deadline?: string | null }) =>
        api.post<Project>("/projects", data),
      update: (id: string, data: Partial<Project>) =>
        api.put<Project>(`/projects/${id}`, data),
      delete: (id: string) => api.delete(`/projects/${id}`),
      members: (id: string) => api.get<ProjectMember[]>(`/projects/${id}/members`),
      invite: (id: string, email: string, role?: MemberRole) =>
        api.post(`/projects/${id}/members`, { email, role }),
      updateMemberRole: (projectId: string, userId: string, newRole: MemberRole) =>
        api.put(`/projects/${projectId}/members/${userId}/role`, { role: newRole }),
      removeMember: (projectId: string, memberId: string) =>
        api.delete(`/projects/${projectId}/members/${memberId}`),
      transferOwnership: (projectId: string, currentOwnerId: string, newOwnerId: string, currentOwnerNewRole: MemberRole) =>
        api.post(`/projects/${projectId}/transfer-ownership`, { currentOwnerId, newOwnerId, currentOwnerNewRole }),
    };

// ─── Tasks ──────────────────────────────────────────────────────────────────
export type TaskStatus = "todo" | "in_progress" | "review" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
}

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  createdAt: string;
  uploadedBy: string;
  uploadedByName: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: string | null;
  assignee_ids: string[];
  project_id: string;
  deadline: string | null;
  position: number;
  created_at: string;
  labels: string[];
  subtasks: Subtask[];
  attachments: TaskAttachment[];
}

export const tasksApi = USE_MOCK
  ? mockTasksApi
  : {
      list: (projectId: string) =>
        api.get<Task[]>(`/projects/${projectId}/tasks`),
      create: (projectId: string, data: Omit<Task, "id" | "created_at">) =>
        api.post<Task>(`/projects/${projectId}/tasks`, data),
      update: (id: string, data: Partial<Task>) =>
        api.put<Task>(`/tasks/${id}`, data),
      delete: (id: string) => api.delete(`/tasks/${id}`),
    };

// ─── Subtasks ───────────────────────────────────────────────────────────────
export const subtasksApi = {
  create: (taskId: string, data: { title: string }) =>
    api.post<Subtask>(`/tasks/${taskId}/subtasks`, data),
  update: (id: string, data: { completed?: boolean; title?: string }) =>
    api.patch<Subtask>(`/subtasks/${id}`, data),
  delete: (id: string) => api.delete(`/subtasks/${id}`),
};

// ─── Attachments & Upload ───────────────────────────────────────────────────
export const uploadApi = {
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post<{ url: string; name: string; size: number; type: string }>("/upload", form);
  },
};

export const attachmentsApi = {
  add: (taskId: string, data: { name: string; size: number; type: string; url: string }) =>
    api.post<TaskAttachment>(`/tasks/${taskId}/attachments`, data),
  remove: (id: string) => api.delete(`/attachments/${id}`),
};

// ─── Comments ───────────────────────────────────────────────────────────────
export interface MentionEntry {
  userId: string;
  name: string;
}

export interface Comment {
  id: string;
  task_id: string;
  user_id: string;
  user_name: string;
  text: string;
  mentions?: MentionEntry[];
  created_at: string;
}

export const commentsApi = USE_MOCK
  ? mockCommentsApi
  : {
      list: (taskId: string) => api.get<Comment[]>(`/tasks/${taskId}/comments`),
      create: (taskId: string, data: { user_id: string; user_name: string; text: string; mentions?: MentionEntry[] }) =>
        api.post<Comment>(`/tasks/${taskId}/comments`, data),
    };

// ─── Labels ─────────────────────────────────────────────────────────────────
export interface Label {
  id: string;
  name: string;
  color: string;
  bgClass: string;
  textClass: string;
  isCustom: boolean;
}

export const labelsApi = {
  list: () => api.get<Label[]>("/labels"),
  create: (data: { name: string; color: string }) => api.post<Label>("/labels", data),
  delete: (id: string) => api.delete(`/labels/${id}`),
};

// ─── Dashboard ──────────────────────────────────────────────────────────────
export interface DashboardStats {
  myTasks: number;
  inProgress: number;
  completed: number;
  overdue: number;
}

export const dashboardApi = USE_MOCK
  ? mockDashboardApi
  : {
      stats: () => api.get<DashboardStats>("/dashboard/stats"),
      overdue: () => api.get<Task[]>("/dashboard/overdue"),
      calendar: (month: string) =>
        api.get<{ tasks: Task[]; projectDeadlines: Array<{ id: string; name: string; deadline: string }> }>(
          "/dashboard/calendar",
          { params: { month } }
        ),
    };

// ─── Activities ─────────────────────────────────────────────────────────────
export interface ActivityEvent {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  userInitial: string;
  action: string;
  details: string;
  taskId?: string;
  taskTitle?: string;
  createdAt: string;
}

export const activitiesApi = {
  list: (params?: { projectId?: string; type?: string; limit?: number }) =>
    api.get<ActivityEvent[]>("/activities", { params }),
};

// ─── Notifications ──────────────────────────────────────────────────────────
export interface NotificationItem {
  id: string;
  userId: string;
  activityId: string;
  read: boolean;
  createdAt: string;
  text: string;
  taskId?: string;
  projectId?: string;
  actorInitial: string;
  actorName: string;
}

export const notificationsApi = {
  list: (unreadOnly?: boolean) =>
    api.get<NotificationItem[]>("/notifications", { params: unreadOnly ? { unreadOnly: true } : {} }),
  markAllRead: () => api.patch("/notifications/read-all"),
  markOneRead: (id: string) => api.patch(`/notifications/${id}/read`),
};

// ─── Analytics ──────────────────────────────────────────────────────────────
export interface AnalyticsData {
  statusCounts: { todo: number; in_progress: number; review: number; done: number };
  priorityCounts: { low: number; medium: number; high: number; urgent: number };
  completionRate: number;
  overdueCount: number;
  totalTasks: number;
  inProgressCount: number;
  memberStats: { id: string; name: string; total: number; done: number }[];
}

export const analyticsApi = USE_MOCK
  ? mockAnalyticsApi
  : {
      get: (projectId?: string) =>
        api.get<AnalyticsData>("/analytics", { params: projectId ? { projectId } : {} }),
    };
