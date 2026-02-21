// Mock API using localStorage — full simulation of all endpoints
import type { AuthUser, Project, ProjectMember, Task, TaskStatus, TaskPriority, DashboardStats, AnalyticsData, Comment, MemberRole } from "./api";
import { isPast } from "date-fns";

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const KEYS = {
  users: "tf_mock_users",
  projects: "tf_mock_projects",
  members: "tf_mock_members",
  tasks: "tf_mock_tasks",
  comments: "tf_mock_comments",
  currentUser: "tf_mock_current_user",
};

function uid(): string {
  return crypto.randomUUID();
}

function load<T>(key: string, fallback: T[] = [] as unknown as T[]): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

function save<T>(key: string, data: T) {
  localStorage.setItem(key, JSON.stringify(data));
}

// Simulate network latency (100-200ms) and wrap in axios-like { data } shape
function delay(): Promise<void> {
  const ms = 100 + Math.random() * 100;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function res<T>(data: T) {
  await delay();
  return { data };
}

function err(message: string): never {
  throw { response: { status: 400, data: { message } } };
}

// ─── Auth ───
interface StoredUser {
  id: string;
  name: string;
  email: string;
  password: string;
}

export const mockAuthApi = {
  register: async (input: { name: string; email: string; password: string }) => {
    const users = load<StoredUser>(KEYS.users);
    if (users.find((u) => u.email === input.email)) err("Email already registered.");
    const user: StoredUser = { id: uid(), ...input };
    users.push(user);
    save(KEYS.users, users);
    const token = `mock_token_${user.id}`;
    localStorage.setItem("taskflow_token", token);
    save(KEYS.currentUser, user.id);
    const authUser: AuthUser = { id: user.id, name: user.name, email: user.email };
    return res({ token, user: authUser });
  },

  login: async (input: { email: string; password: string }) => {
    const users = load<StoredUser>(KEYS.users);
    const user = users.find((u) => u.email === input.email && u.password === input.password);
    if (!user) err("Invalid email or password.");
    const token = `mock_token_${user!.id}`;
    localStorage.setItem("taskflow_token", token);
    save(KEYS.currentUser, user!.id);
    const authUser: AuthUser = { id: user!.id, name: user!.name, email: user!.email };
    return res({ token, user: authUser });
  },

  me: async () => {
    const token = localStorage.getItem("taskflow_token");
    if (!token) err("Not authenticated.");
    const userId = token!.replace("mock_token_", "");
    const users = load<StoredUser>(KEYS.users);
    const user = users.find((u) => u.id === userId);
    if (!user) err("User not found.");
    // Also update tf_mock_current_user with full user object for Settings page
    save(KEYS.currentUser, { id: user!.id, name: user!.name, email: user!.email });
    return res({ user: { id: user!.id, name: user!.name, email: user!.email } as AuthUser });
  },
};

// ─── Projects ───
export const mockProjectsApi = {
  list: async () => {
    const userId = getCurrentUserId();
    const projects = load<Project>(KEYS.projects);
    const members = load<ProjectMember>(KEYS.members);
    const memberProjectIds = new Set(members.filter((m) => m.user_id === userId).map((m) => m.project_id));
    const filtered = projects.filter((p) => p.owner_id === userId || memberProjectIds.has(p.id));
    return res(filtered);
  },

  create: async (data: { name: string; description: string; owner_id: string }) => {
    const projects = load<Project>(KEYS.projects);
    const project: Project = {
      id: uid(),
      name: data.name,
      description: data.description,
      owner_id: data.owner_id,
      created_at: new Date().toISOString(),
    };
    projects.push(project);
    save(KEYS.projects, projects);

    // Auto-add owner as member
    const members = load<ProjectMember>(KEYS.members);
    const users = load<StoredUser>(KEYS.users);
    const ownerUser = users.find((u) => u.id === data.owner_id);
    members.push({
      id: uid(),
      project_id: project.id,
      user_id: data.owner_id,
      role: "owner",
      joined_at: new Date().toISOString(),
      profile: ownerUser ? { id: ownerUser.id, name: ownerUser.name, email: ownerUser.email } : undefined,
    });
    save(KEYS.members, members);

    return res(project);
  },

  update: async (id: string, data: Partial<Project>) => {
    const projects = load<Project>(KEYS.projects);
    const idx = projects.findIndex((p) => p.id === id);
    if (idx === -1) err("Project not found.");
    projects[idx] = { ...projects[idx], ...data };
    save(KEYS.projects, projects);
    return res(projects[idx]);
  },

  delete: async (id: string) => {
    let projects = load<Project>(KEYS.projects);
    projects = projects.filter((p) => p.id !== id);
    save(KEYS.projects, projects);
    let members = load<ProjectMember>(KEYS.members);
    members = members.filter((m) => m.project_id !== id);
    save(KEYS.members, members);
    let tasks = load<Task>(KEYS.tasks);
    tasks = tasks.filter((t) => t.project_id !== id);
    save(KEYS.tasks, tasks);
    return res(null);
  },

  members: async (id: string) => {
    const members = load<ProjectMember>(KEYS.members);
    const users = load<StoredUser>(KEYS.users);
    // Always return fresh profile data from the users store
    const projectMembers = members.filter((m) => m.project_id === id).map((m) => {
      const freshUser = users.find((u) => u.id === m.user_id);
      return {
        ...m,
        profile: freshUser
          ? { id: freshUser.id, name: freshUser.name, email: freshUser.email }
          : m.profile || { id: m.user_id, name: m.user_id.split("@")[0] || "Unknown", email: "" },
      };
    });
    return res(projectMembers);
  },

  invite: async (id: string, email: string, role?: MemberRole) => {
    const users = load<StoredUser>(KEYS.users);
    const user = users.find((u) => u.email === email);
    if (!user) err("User not found. They need to register first.");
    const members = load<ProjectMember>(KEYS.members);
    if (members.find((m) => m.project_id === id && m.user_id === user!.id)) err("User is already a member.");
    members.push({
      id: uid(),
      project_id: id,
      user_id: user!.id,
      role: role || "worker",
      joined_at: new Date().toISOString(),
      profile: { id: user!.id, name: user!.name, email: user!.email },
    });
    save(KEYS.members, members);
    return res(null);
  },

  updateMemberRole: async (projectId: string, userId: string, newRole: MemberRole) => {
    const members = load<ProjectMember>(KEYS.members);
    const idx = members.findIndex((m) => m.project_id === projectId && m.user_id === userId);
    if (idx === -1) err("Member not found.");
    members[idx].role = newRole;
    save(KEYS.members, members);
    return res(null);
  },

  transferOwnership: async (projectId: string, currentOwnerId: string, newOwnerId: string, currentOwnerNewRole: MemberRole) => {
    const members = load<ProjectMember>(KEYS.members);
    const projects = load<Project>(KEYS.projects);

    // Update project owner_id
    const pIdx = projects.findIndex((p) => p.id === projectId);
    if (pIdx === -1) err("Project not found.");
    projects[pIdx].owner_id = newOwnerId;
    save(KEYS.projects, projects);

    // Update member roles
    const ownerIdx = members.findIndex((m) => m.project_id === projectId && m.user_id === currentOwnerId);
    const newOwnerIdx = members.findIndex((m) => m.project_id === projectId && m.user_id === newOwnerId);
    if (ownerIdx !== -1) members[ownerIdx].role = currentOwnerNewRole;
    if (newOwnerIdx !== -1) members[newOwnerIdx].role = "owner";
    save(KEYS.members, members);
    return res(null);
  },
};

// ─── Tasks ───
export const mockTasksApi = {
  list: async (projectId: string) => {
    const tasks = load<Task>(KEYS.tasks);
    return res(
      tasks.filter((t) => t.project_id === projectId).map((t) => ({
        ...t,
        assignee_ids: t.assignee_ids || (t.assignee_id ? [t.assignee_id] : []),
      })).sort((a, b) => a.position - b.position)
    );
  },

  create: async (projectId: string, data: Omit<Task, "id" | "created_at">) => {
    const tasks = load<Task>(KEYS.tasks);
    const task: Task = {
      ...data,
      id: uid(),
      project_id: projectId,
      assignee_ids: data.assignee_ids || (data.assignee_id ? [data.assignee_id] : []),
      labels: data.labels || [],
      subtasks: data.subtasks || [],
      attachments: data.attachments || [],
      created_at: new Date().toISOString(),
    };
    tasks.push(task);
    save(KEYS.tasks, tasks);
    return res(task);
  },

  update: async (id: string, data: Partial<Task>) => {
    const tasks = load<Task>(KEYS.tasks);
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) err("Task not found.");
    tasks[idx] = { ...tasks[idx], ...data };
    save(KEYS.tasks, tasks);
    return res(tasks[idx]);
  },

  delete: async (id: string) => {
    let tasks = load<Task>(KEYS.tasks);
    tasks = tasks.filter((t) => t.id !== id);
    save(KEYS.tasks, tasks);
    return res(null);
  },
};

// ─── Comments ───
export const mockCommentsApi = {
  list: async (taskId: string) => {
    const comments = load<Comment>(KEYS.comments);
    return res(
      comments.filter((c) => c.task_id === taskId).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    );
  },

  create: async (taskId: string, data: { user_id: string; user_name: string; text: string; mentions?: Array<{ userId: string; name: string }> }) => {
    const comments = load<Comment>(KEYS.comments);
    const comment: Comment = {
      id: uid(),
      task_id: taskId,
      user_id: data.user_id,
      user_name: data.user_name,
      text: data.text,
      mentions: data.mentions || [],
      created_at: new Date().toISOString(),
    };
    comments.push(comment);
    save(KEYS.comments, comments);
    return res(comment);
  },
};

// ─── Dashboard ───
export const mockDashboardApi = {
  stats: async () => {
    const userId = getCurrentUserId();
    const tasks = load<Task>(KEYS.tasks).map((t) => ({ ...t, assignee_ids: t.assignee_ids || (t.assignee_id ? [t.assignee_id] : []) }));
    const myTasks = tasks.filter((t) => t.assignee_ids.includes(userId));
    const stats: DashboardStats = {
      myTasks: myTasks.length,
      inProgress: myTasks.filter((t) => t.status === "in_progress").length,
      completed: myTasks.filter((t) => t.status === "done").length,
      overdue: myTasks.filter((t) => t.deadline && t.status !== "done" && isPast(parseLocalDate(t.deadline))).length,
    };
    return res(stats);
  },

  overdue: async () => {
    const userId = getCurrentUserId();
    const tasks = load<Task>(KEYS.tasks).map((t) => ({ ...t, assignee_ids: t.assignee_ids || (t.assignee_id ? [t.assignee_id] : []) }));
    const overdue = tasks
      .filter((t) => t.assignee_ids.includes(userId) && t.deadline && t.status !== "done" && isPast(parseLocalDate(t.deadline)))
      .slice(0, 5);
    return res(overdue);
  },
};

// ─── Analytics ───
export const mockAnalyticsApi = {
  get: async (projectId?: string) => {
    const allTasks = load<Task>(KEYS.tasks);
    const tasks = projectId ? allTasks.filter((t) => t.project_id === projectId) : allTasks;
    const members = load<ProjectMember>(KEYS.members);

    const total = tasks.length;
    const done = tasks.filter((t) => t.status === "done").length;

    const memberMap: Record<string, { name: string; total: number; done: number }> = {};
    tasks.forEach((t) => {
      const ids = t.assignee_ids || (t.assignee_id ? [t.assignee_id] : []);
      ids.forEach((aid) => {
        if (!memberMap[aid]) {
          const m = members.find((m) => m.user_id === aid);
          memberMap[aid] = { name: m?.profile?.name || "Unknown", total: 0, done: 0 };
        }
        memberMap[aid].total++;
        if (t.status === "done") memberMap[aid].done++;
      });
    });

    const data: AnalyticsData = {
      statusCounts: {
        todo: tasks.filter((t) => t.status === "todo").length,
        in_progress: tasks.filter((t) => t.status === "in_progress").length,
        review: tasks.filter((t) => t.status === "review").length,
        done,
      },
      priorityCounts: {
        low: tasks.filter((t) => t.priority === "low").length,
        medium: tasks.filter((t) => t.priority === "medium").length,
        high: tasks.filter((t) => t.priority === "high").length,
        urgent: tasks.filter((t) => t.priority === "urgent").length,
      },
      completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
      overdueCount: tasks.filter((t) => t.deadline && t.status !== "done" && isPast(parseLocalDate(t.deadline))).length,
      totalTasks: total,
      inProgressCount: tasks.filter((t) => t.status === "in_progress").length,
      memberStats: Object.entries(memberMap).map(([id, v]) => ({ id, ...v })),
    };
    return res(data);
  },
};

// ─── Helpers ───
function getCurrentUserId(): string {
  const token = localStorage.getItem("taskflow_token");
  if (!token) return "";
  return token.replace("mock_token_", "");
}
