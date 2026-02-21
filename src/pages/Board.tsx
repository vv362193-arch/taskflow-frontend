import { useState, useMemo, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { isPast, parseISO, differenceInCalendarDays, format as formatDate } from "date-fns";
import {
  DndContext, DragStartEvent, DragOverEvent, DragEndEvent,
  PointerSensor, useSensor, useSensors, DragOverlay, useDroppable,
} from "@dnd-kit/core";
import { useProjects, useProjectMembers, useCurrentUserRole } from "@/hooks/useProjects";
import { useTasks, useCreateTask, useUpdateTask, useDeleteTask, Task, TaskStatus, TaskPriority } from "@/hooks/useTasks";
import { useLabels } from "@/hooks/useLabels";
import { useAuth } from "@/contexts/AuthContext";
import { playStatusSound } from "@/utils/sounds";
import { notifyTaskStatusChange } from "@/components/PushNotifications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Users, Search, FolderKanban, Filter, X, Tag, Kanban, Calendar, AlertTriangle, ChevronDown, ChevronRight, Layers } from "lucide-react";
import KanbanColumn from "@/components/KanbanColumn";
import { TaskCardContent } from "@/components/TaskCard";
import DraggableTaskCard from "@/components/DraggableTaskCard";
import TaskDialog from "@/components/TaskDialog";
import InviteMemberDialog from "@/components/InviteMemberDialog";
import NotificationBell from "@/components/NotificationBell";
import BoardCustomizePanel, { BoardSettings, loadBoardSettings, saveBoardSettings, getDefaultBoardSettings } from "@/components/BoardCustomizePanel";
import ExportButton from "@/components/ExportButton";
import { validateMove } from "@/lib/workflow";
import { toast } from "@/hooks/use-toast";
import { addActivity } from "@/lib/activity";
import { generateNotifications } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { useQueries } from "@tanstack/react-query";
import { tasksApi, projectsApi, Project, ProjectColor } from "@/lib/api";
import { getProjectColorClass } from "@/components/EditProjectDialog";

const STATUSES: TaskStatus[] = ["todo", "in_progress", "review", "done"];
const dropAnimation = null;

type ViewMode = "board";


// Priority/assignee grouping helpers
const PRIORITY_ORDER: TaskPriority[] = ["urgent", "high", "medium", "low"];
const PRIORITY_LABELS: Record<string, string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };

// Color class lookup for project dots on kanban
const PROJECT_DOT_COLORS: Record<ProjectColor, string> = {
  indigo: "bg-indigo-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  pink: "bg-pink-500",
  cyan: "bg-cyan-500",
};

// ── Collapsible project group header inside a kanban column ─────────────────
function ProjectGroupHeader({
  project,
  count,
  collapsed,
  onToggle,
}: {
  project: Project;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const dotClass = getProjectColorClass(project.color);
  return (
    <button
      onClick={onToggle}
      className="flex w-full items-center gap-1.5 rounded px-1 py-1 text-left hover:bg-white/5 transition-colors group"
    >
      <div className={cn("h-2 w-2 shrink-0 rounded-full", dotClass)} />
      <span className="flex-1 truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground group-hover:text-foreground transition-colors">
        {project.name}
      </span>
      <span className="text-[10px] text-muted-foreground">{count}</span>
      {collapsed ? <ChevronRight size={10} className="text-muted-foreground" /> : <ChevronDown size={10} className="text-muted-foreground" />}
    </button>
  );
}

// ── Kanban column with project sub-groups ────────────────────────────────────
const AP_STATUS_DOT: Record<string, string> = {
  todo: "bg-muted-foreground", in_progress: "bg-blue-500", review: "bg-amber-500", done: "bg-green-500",
};
const AP_STATUS_LABEL: Record<string, string> = {
  todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done",
};

function AllProjectsColumn({
  status,
  tasks,
  projects,
  onTaskClick,
  allMemberMaps,
  isOverColumn,
  activeTaskId,
  isFiltered,
}: {
  status: TaskStatus;
  tasks: Task[];
  projects: Project[];
  onTaskClick: (task: Task) => void;
  allMemberMaps: Record<string, Record<string, string>>;
  isOverColumn?: boolean;
  activeTaskId?: string | null;
  isFiltered?: boolean;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const { setNodeRef } = useDroppable({ id: status });

  // Group tasks by project
  const byProject = useMemo(() => {
    const map: Record<string, Task[]> = {};
    tasks.forEach((t) => {
      if (!map[t.project_id]) map[t.project_id] = [];
      map[t.project_id].push(t);
    });
    return map;
  }, [tasks]);

  const toggleCollapse = (pid: string) =>
    setCollapsed((prev) => ({ ...prev, [pid]: !prev[pid] }));

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col rounded-xl border transition-colors duration-100 min-h-[200px] p-3",
        isOverColumn
          ? "border-primary/40 bg-primary/[0.07] shadow-[inset_0_0_24px_hsl(var(--primary)/0.05)]"
          : "border-border bg-muted/30"
      )}
    >
      <div className="flex items-center gap-2 mb-3">
        <div className={cn("h-2 w-2 rounded-full", AP_STATUS_DOT[status] || "bg-muted-foreground")} />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {AP_STATUS_LABEL[status] || status}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">{tasks.length}</span>
      </div>

      <div className="flex flex-1 flex-col gap-3">
        {projects.filter((p) => byProject[p.id]?.length > 0).map((project) => {
          const projectTasks = byProject[project.id] || [];
          const isCollapsed = collapsed[project.id];
          const memberMap = allMemberMaps[project.id] || {};
          return (
            <div key={project.id} className="flex flex-col gap-1">
              <ProjectGroupHeader
                project={project}
                count={projectTasks.length}
                collapsed={isCollapsed}
                onToggle={() => toggleCollapse(project.id)}
              />
              {!isCollapsed && (
                <div className="flex flex-col gap-1.5 pl-1">
                  {projectTasks.map((task) => (
                    <button
                      key={task.id}
                      className="w-full text-left"
                      onClick={() => onTaskClick(task)}
                    >
                      <TaskCardContent
                        task={task}
                        assigneeNames={(task.assignee_ids || []).map((id) => memberMap[id]).filter(Boolean)}
                        compact={false}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {tasks.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8">
            <Plus size={16} className="text-zinc-700" />
            <p className="text-xs text-zinc-700">
              {isFiltered ? "No matching tasks" : "Drop tasks here"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Project badge shown on task cards ────────────────────────────────────────
function ProjectBadge({ project }: { project: Project }) {
  const dotClass = getProjectColorClass(project.color);
  return (
    <span className="mb-1 flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground w-fit max-w-full">
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass)} />
      <span className="truncate">{project.name}</span>
    </span>
  );
}

// ── Hook: fetch all tasks across all projects ─────────────────────────────────
function useAllProjectsTasks(projects: Project[]) {
  const results = useQueries({
    queries: projects.map((p) => ({
      queryKey: ["tasks", p.id],
      queryFn: async () => {
        const { data } = await tasksApi.list(p.id);
        return data as Task[];
      },
      enabled: projects.length > 0,
    })),
  });
  return useMemo(() => {
    const all: Task[] = [];
    results.forEach((r) => { if (r.data) all.push(...r.data); });
    return all;
  }, [results]);
}

// ── Hook: fetch all members across all projects ───────────────────────────────
function useAllProjectsMembers(projects: Project[]) {
  const { data: allProjectsMembers } = useQueries({
    queries: projects.map((p) => ({
      queryKey: ["project-members", p.id],
      queryFn: async () => {
        const { data } = await projectsApi.members(p.id);
        return { projectId: p.id, members: data };
      },
      enabled: projects.length > 0,
    })),
    combine: (results) => ({
      data: results.reduce<Record<string, { userId: string; name: string }[]>>(
        (acc, r) => {
          if (r.data) {
            acc[r.data.projectId] = (r.data.members || []).map((m: any) => ({
              userId: m.user_id,
              name: m.profile?.name || "Unknown",
            }));
          }
          return acc;
        },
        {}
      ),
    }),
  });
  // Build memberMap per project and a unified one
  const allMemberMaps = useMemo(() => {
    const maps: Record<string, Record<string, string>> = {};
    Object.entries(allProjectsMembers || {}).forEach(([pid, members]) => {
      maps[pid] = {};
      members.forEach((m) => { maps[pid][m.userId] = m.name; });
    });
    return maps;
  }, [allProjectsMembers]);

  const unifiedMemberMap = useMemo(() => {
    const map: Record<string, string> = {};
    Object.values(allMemberMaps).forEach((m) => Object.assign(map, m));
    return map;
  }, [allMemberMaps]);

  return { allMemberMaps, unifiedMemberMap };
}

export default function Board() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: projects = [] } = useProjects();
  const project = projects.find((p) => p.id === projectId);
  const { data: singleTasks = [] } = useTasks(projectId);
  const { data: members = [] } = useProjectMembers(projectId);
  const { data: allLabels = [] } = useLabels();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const navigate = useNavigate();
  const userRole = useCurrentUserRole(projectId);
  const { user } = useAuth();

  // All-projects mode
  const isAllProjects = !projectId;
  const allProjectsTasks = useAllProjectsTasks(isAllProjects ? projects : []);
  const { allMemberMaps, unifiedMemberMap } = useAllProjectsMembers(isAllProjects ? projects : []);

  // Tasks source depends on mode
  const tasks = isAllProjects ? allProjectsTasks : singleTasks;

  const viewMode: ViewMode = "board";
  const [boardSettings, setBoardSettings] = useState<BoardSettings>(() =>
    projectId ? loadBoardSettings(projectId) : getDefaultBoardSettings()
  );

  useEffect(() => {
    setBoardSettings(projectId ? loadBoardSettings(projectId) : getDefaultBoardSettings());
  }, [projectId]);

  const [teamOpen, setTeamOpen] = useState(false);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDialogProjectId, setTaskDialogProjectId] = useState<string | undefined>(projectId);
  const [search, setSearch] = useState("");
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);

  // Filters
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [filterMemberIds, setFilterMemberIds] = useState<string[]>([]);
  const [filterLabelIds, setFilterLabelIds] = useState<string[]>([]);
  const [filterProjectIds, setFilterProjectIds] = useState<string[]>([]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // MemberMap — per-project in all-projects mode, single in single-project mode
  const memberMap = useMemo(() => {
    if (isAllProjects) return unifiedMemberMap;
    const map: Record<string, string> = {};
    members.forEach((m) => { if (m.profile) map[m.user_id] = m.profile.name; });
    return map;
  }, [isAllProjects, members, unifiedMemberMap]);

  const labelMap = useMemo(() => {
    const map: Record<string, string> = {};
    allLabels.forEach((l) => { map[l.id] = l.name; });
    return map;
  }, [allLabels]);

  // Project map for quick lookup
  const projectMap = useMemo(() => {
    const map: Record<string, Project> = {};
    projects.forEach((p) => { map[p.id] = p; });
    return map;
  }, [projects]);

  const hasActiveFilters = assignedToMe || filterMemberIds.length > 0 || filterLabelIds.length > 0 || filterProjectIds.length > 0;

  const filteredTasks = useMemo(() => {
    let result = tasks;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((t) => t.title.toLowerCase().includes(q));
    }
    if (assignedToMe && user) {
      result = result.filter((t) => {
        const ids = t.assignee_ids?.length ? t.assignee_ids : (t.assignee_id ? [t.assignee_id] : []);
        return ids.includes(user.id);
      });
    }
    if (filterMemberIds.length > 0) {
      result = result.filter((t) => {
        const ids = t.assignee_ids?.length ? t.assignee_ids : (t.assignee_id ? [t.assignee_id] : []);
        return filterMemberIds.some((fid) => ids.includes(fid));
      });
    }
    if (filterLabelIds.length > 0) {
      result = result.filter((t) => {
        const tLabels = t.labels || [];
        return filterLabelIds.some((lid) => tLabels.includes(lid));
      });
    }
    if (filterProjectIds.length > 0) {
      result = result.filter((t) => filterProjectIds.includes(t.project_id));
    }
    return result;
  }, [tasks, search, assignedToMe, filterMemberIds, filterLabelIds, filterProjectIds, user]);

  // Compute columns (single-project only for groupBy features)
  const { columns, columnIds } = useMemo(() => {
    if (isAllProjects) {
      // In all-projects mode, always group by status
      const map: Record<string, Task[]> = {};
      STATUSES.forEach((s) => { map[s] = []; });
      filteredTasks.forEach((t) => { if (map[t.status]) map[t.status].push(t); });
      return { columns: map, columnIds: STATUSES as string[] };
    }
    const { groupBy, columnOrder, hiddenStatuses } = boardSettings;

    if (groupBy === "status") {
      const visibleOrder = columnOrder.filter((s) => !hiddenStatuses.includes(s));
      const map: Record<string, Task[]> = {};
      STATUSES.forEach((s) => { map[s] = []; });
      filteredTasks.forEach((t) => { if (map[t.status]) map[t.status].push(t); });
      return { columns: map, columnIds: visibleOrder };
    }

    if (groupBy === "priority") {
      const map: Record<string, Task[]> = {};
      PRIORITY_ORDER.forEach((p) => { map[p] = []; });
      filteredTasks.forEach((t) => { if (map[t.priority]) map[t.priority].push(t); });
      return { columns: map, columnIds: PRIORITY_ORDER };
    }

    if (groupBy === "assignee") {
      const map: Record<string, Task[]> = { unassigned: [] };
      filteredTasks.forEach((t) => {
        const ids = t.assignee_ids?.length ? t.assignee_ids : (t.assignee_id ? [t.assignee_id] : []);
        if (!ids.length) { map["unassigned"].push(t); }
        else {
          ids.forEach((id) => {
            if (!map[id]) map[id] = [];
            map[id].push(t);
          });
        }
      });
      const ids = ["unassigned", ...Object.keys(memberMap)];
      return { columns: map, columnIds: ids.filter((id) => map[id]) };
    }

    return { columns: {}, columnIds: [] };
  }, [filteredTasks, boardSettings, memberMap, isAllProjects]);

  const getColumnLabel = (id: string) => {
    if (boardSettings.groupBy === "priority") return PRIORITY_LABELS[id] || id;
    if (boardSettings.groupBy === "assignee") return id === "unassigned" ? "Unassigned" : (memberMap[id] || id);
    return id;
  };

  const maxPosition = useMemo(() => Math.max(0, ...tasks.map((t) => t.position)), [tasks]);

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id);
    if (task) setActiveTask(task);
  };

  const handleDragOver = (event: DragOverEvent) => {
    setOverColumnId(event.over ? (event.over.id as string) : null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    setOverColumnId(null);
    const { active, over } = event;
    if (!over) return;
    const taskId = active.id as string;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const pid = task.project_id;
    const newColumnId = over.id as string;

    if (isAllProjects || boardSettings.groupBy === "status") {
      if (!STATUSES.includes(newColumnId as TaskStatus)) return;
      const newStatus = newColumnId as TaskStatus;
      if (task.status === newStatus) return;
      const result = validateMove(task.status, newStatus, userRole);
      if (!result.allowed) {
        toast({ title: "Move not allowed", description: result.message, variant: "destructive" });
        return;
      }
      updateTask.mutate({ id: task.id, status: newStatus, project_id: pid }, {
        onSuccess: () => { playStatusSound(newStatus); },
      });
      if (user) {
        const statusLabels: Record<string, string> = { todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done" };
        const details = newStatus === "done"
          ? `${user.name} completed "${task.title}"`
          : `${user.name} moved "${task.title}" from ${statusLabels[task.status]} to ${statusLabels[newStatus]}`;
        const action = newStatus === "done" ? "task_completed" : "task_moved";
        const ev = addActivity({ projectId: pid, userId: user.id, userName: user.name, userInitial: user.name.charAt(0).toUpperCase(), action, details, taskId: task.id, taskTitle: task.title });
        const assigneeIds = task.assignee_ids?.length ? task.assignee_ids : (task.assignee_id ? [task.assignee_id] : []);
        generateNotifications(ev, assigneeIds, user.id, user.name, user.name.charAt(0).toUpperCase());
        notifyTaskStatusChange({
          actorName: user.name,
          actorInitial: user.name.charAt(0).toUpperCase(),
          actorId: user.id,
          taskTitle: task.title,
          taskId: task.id,
          projectId: pid,
          fromStatus: task.status,
          toStatus: newStatus,
          assigneeIds,
        });
      }
    } else if (boardSettings.groupBy === "priority") {
      if (task.priority === newColumnId) return;
      updateTask.mutate({ id: task.id, priority: newColumnId as TaskPriority, project_id: pid });
    } else if (boardSettings.groupBy === "assignee") {
      if (newColumnId === "unassigned") {
        updateTask.mutate({ id: task.id, assignee_id: null, assignee_ids: [], project_id: pid });
      } else {
        updateTask.mutate({ id: task.id, assignee_id: newColumnId, assignee_ids: [newColumnId], project_id: pid });
      }
    }
  };

  const handleDragCancel = () => { setActiveTask(null); setOverColumnId(null); };

  const handleTaskClick = (task: Task) => {
    setEditingTask(task);
    setTaskDialogProjectId(task.project_id);
    setTaskDialogOpen(true);
  };

  const handleNewTask = () => {
    setEditingTask(null);
    setTaskDialogProjectId(projectId);
    setTaskDialogOpen(true);
  };

  useEffect(() => {
    const handler = () => { if (projectId) handleNewTask(); };
    window.addEventListener("taskflow:new-task", handler);
    return () => window.removeEventListener("taskflow:new-task", handler);
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleQuickCreate = useCallback(async (columnId: string, title: string) => {
    if (!projectId || !title.trim()) return;
    const taskData = {
      title: title.trim(),
      description: "",
      project_id: projectId,
      position: maxPosition + 1,
      priority: "medium" as TaskPriority,
      labels: [],
      subtasks: [],
      attachments: [],
      assignee_id: null,
      assignee_ids: [],
      deadline: null,
      status: (boardSettings.groupBy === "status" ? columnId : "todo") as TaskStatus,
    };
    if (boardSettings.groupBy === "priority") {
      (taskData as any).priority = columnId as TaskPriority;
      taskData.status = "todo";
    }
    try {
      await createTask.mutateAsync(taskData);
    } catch (err: any) {
      toast({ title: "Error creating task", description: err.message, variant: "destructive" });
    }
  }, [projectId, maxPosition, boardSettings.groupBy, createTask]);

  const handleTableUpdateTask = (id: string, updates: Partial<Task>) => {
    const task = tasks.find((t) => t.id === id);
    const pid = task?.project_id || projectId;
    if (!pid) return;
    updateTask.mutate({ id, project_id: pid, ...updates }, {
      onSuccess: () => {
        if (updates.status) playStatusSound(updates.status);
      },
    });
  };

  const handleTableDeleteTasks = (ids: string[]) => {
    ids.forEach((id) => {
      const task = tasks.find((t) => t.id === id);
      const pid = task?.project_id || projectId;
      if (pid) deleteTask.mutate({ id, project_id: pid });
    });
  };

  const toggleFilterMember = (userId: string) =>
    setFilterMemberIds((prev) => prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]);

  const toggleFilterLabel = (labelId: string) =>
    setFilterLabelIds((prev) => prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId]);

  const toggleFilterProject = (pid: string) =>
    setFilterProjectIds((prev) => prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]);

  const clearFilters = () => {
    setAssignedToMe(false);
    setFilterMemberIds([]);
    setFilterLabelIds([]);
    setFilterProjectIds([]);
  };

  const canCreateTask = !isAllProjects && userRole !== "worker" && !!userRole;

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full flex-col p-6 page-enter">
      {/* Header */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-foreground">
                {isAllProjects ? "All Projects" : (project?.name || "Board")}
              </h1>
              {!isAllProjects && project?.deadline && (() => {
                const date = parseISO(project.deadline);
                const overdue = isPast(date);
                const daysLeft = differenceInCalendarDays(date, new Date());
                return (
                  <span className={cn(
                    "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                    overdue ? "bg-red-500/15 text-red-400" : daysLeft <= 3 ? "bg-amber-500/15 text-amber-400" : "bg-muted text-muted-foreground"
                  )}>
                    {overdue ? <AlertTriangle size={9} /> : <Calendar size={9} />}
                    {overdue ? `Overdue · ${formatDate(date, "MMM d")}` : `Due ${formatDate(date, "MMM d")}`}
                  </span>
                );
              })()}
              {isAllProjects && (
                <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                  <Layers size={9} /> {projects.length} projects · {tasks.length} tasks
                </span>
              )}
            </div>
            {isAllProjects
              ? <p className="mt-0.5 text-sm text-muted-foreground">Viewing tasks across all your projects.</p>
              : project?.description
              ? <p className="mt-0.5 text-sm text-muted-foreground">{project.description}</p>
              : <p className="mt-0.5 text-sm text-muted-foreground">Manage your project tasks.</p>
            }
          </div>

        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-44 pl-8 text-sm"
            />
          </div>
          {!isAllProjects && (
            <Button size="sm" variant="outline" onClick={() => setTeamOpen(true)}>
              <Users size={14} /> Team
            </Button>
          )}
          <ExportButton
            tasks={filteredTasks}
            projectName={isAllProjects ? "All Projects" : (project?.name || "Project")}
            memberMap={memberMap}
            labelMap={labelMap}
          />
          {!isAllProjects && viewMode === "board" && projectId && (
            <BoardCustomizePanel
              projectId={projectId}
              settings={boardSettings}
              onChange={setBoardSettings}
            />
          )}
          {canCreateTask && (
            <Button size="sm" onClick={handleNewTask}>
              <Plus size={14} /> New Task
            </Button>
          )}
          <NotificationBell />
        </div>
      </div>

      {/* Filter bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setAssignedToMe(!assignedToMe)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors",
            assignedToMe ? "bg-primary/15 border-primary/40 text-primary" : "bg-secondary border-border text-muted-foreground hover:text-foreground"
          )}
        >
          Assigned to me
        </button>

        {/* Filter by member */}
        {!isAllProjects && (
          <Popover>
            <PopoverTrigger asChild>
              <button className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors",
                filterMemberIds.length > 0 ? "bg-primary/15 border-primary/40 text-primary" : "bg-secondary border-border text-muted-foreground hover:text-foreground"
              )}>
                <Filter size={12} />
                {filterMemberIds.length > 0 ? `Filtered: ${filterMemberIds.length} member${filterMemberIds.length > 1 ? "s" : ""}` : "Filter by member"}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-2" align="start">
              <div className="max-h-[200px] overflow-y-auto">
                {members.map((m) => {
                  const name = m.profile?.name || "Unknown";
                  const checked = filterMemberIds.includes(m.user_id);
                  return (
                    <button key={m.user_id} onClick={() => toggleFilterMember(m.user_id)} className="flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left hover:bg-accent/50 transition-colors">
                      <Checkbox checked={checked} className="pointer-events-none" />
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[10px] font-medium text-foreground">{name.charAt(0).toUpperCase()}</span>
                      <span className="text-sm text-foreground">{name}</span>
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {/* Filter by label */}
        <Popover>
          <PopoverTrigger asChild>
            <button className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors",
              filterLabelIds.length > 0 ? "bg-primary/15 border-primary/40 text-primary" : "bg-secondary border-border text-muted-foreground hover:text-foreground"
            )}>
              <Tag size={12} />
              {filterLabelIds.length > 0 ? `Labels: ${filterLabelIds.length}` : "Filter by label"}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-2" align="start">
            <div className="max-h-[200px] overflow-y-auto">
              {allLabels.map((label) => {
                const checked = filterLabelIds.includes(label.id);
                return (
                  <button key={label.id} onClick={() => toggleFilterLabel(label.id)} className="flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left hover:bg-accent/50 transition-colors">
                    <Checkbox checked={checked} className="pointer-events-none" />
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium", label.bgClass, label.textClass)}>{label.name}</span>
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* Filter by project (only in all-projects mode) */}
        {isAllProjects && projects.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <button className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors",
                filterProjectIds.length > 0 ? "bg-primary/15 border-primary/40 text-primary" : "bg-secondary border-border text-muted-foreground hover:text-foreground"
              )}>
                <FolderKanban size={12} />
                {filterProjectIds.length > 0 ? `Projects: ${filterProjectIds.length}` : "Filter by project"}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-60 p-2" align="start">
              <div className="max-h-[240px] overflow-y-auto">
                {projects.map((p) => {
                  const checked = filterProjectIds.includes(p.id);
                  const dotClass = getProjectColorClass(p.color);
                  return (
                    <button key={p.id} onClick={() => toggleFilterProject(p.id)} className="flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left hover:bg-accent/50 transition-colors">
                      <Checkbox checked={checked} className="pointer-events-none" />
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", dotClass)} />
                      <span className="text-sm text-foreground truncate">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {hasActiveFilters && (
          <button onClick={clearFilters} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <X size={12} /> Clear filters
          </button>
        )}
      </div>

      {/* Views */}
      {viewMode === "board" && (
        <>
          {isAllProjects ? (
            // All-projects kanban: each column has project sub-groups
            <div className="grid flex-1 gap-4 overflow-x-auto sm:grid-cols-2 lg:grid-cols-4">
              {STATUSES.map((status) => (
                <AllProjectsColumn
                  key={status}
                  status={status}
                  tasks={columns[status] || []}
                  projects={projects.filter((p) =>
                    filterProjectIds.length === 0 || filterProjectIds.includes(p.id)
                  )}
                  onTaskClick={handleTaskClick}
                  allMemberMaps={allMemberMaps}
                  isOverColumn={overColumnId === status}
                  activeTaskId={activeTask?.id}
                  isFiltered={hasActiveFilters || !!search.trim()}
                />
              ))}
            </div>
          ) : (
            // Single-project kanban (existing behavior)
            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel}>
              <div className={cn(
                "grid flex-1 gap-4 overflow-x-auto",
                columnIds.length <= 2 ? "sm:grid-cols-2" :
                columnIds.length === 3 ? "sm:grid-cols-3" :
                "sm:grid-cols-2 lg:grid-cols-4"
              )}>
                {columnIds.map((colId) => (
                  <KanbanColumn
                    key={colId}
                    status={colId}
                    tasks={columns[colId] || []}
                    onTaskClick={handleTaskClick}
                    memberMap={memberMap}
                    isOverColumn={overColumnId === colId}
                    activeTaskId={activeTask?.id}
                    isFiltered={hasActiveFilters || !!search.trim()}
                    density={boardSettings.density}
                    label={boardSettings.groupBy !== "status" ? getColumnLabel(colId) : undefined}
                  />
                ))}
              </div>
              <DragOverlay dropAnimation={{ duration: 150, easing: "ease" }}>
                {activeTask ? (
                  <div className="rotate-[1deg] scale-[1.03] cursor-grabbing">
                    <TaskCardContent
                      task={activeTask}
                      assigneeNames={(activeTask.assignee_ids || []).map((id) => memberMap[id]).filter(Boolean)}
                      className="shadow-2xl shadow-black/50 ring-1 ring-primary/40 max-w-[280px]"
                      compact={boardSettings.density === "compact"}
                    />
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </>
      )}


      {taskDialogOpen && taskDialogProjectId && (
        <TaskDialog
          open={taskDialogOpen}
          onOpenChange={setTaskDialogOpen}
          projectId={taskDialogProjectId}
          task={editingTask}
          members={isAllProjects
            ? Object.entries(allMemberMaps[taskDialogProjectId] || {}).map(([userId, name]) => ({
                id: userId, project_id: taskDialogProjectId, user_id: userId, role: "worker", joined_at: "",
                profile: { id: userId, name, email: "" },
              }))
            : members
          }
          maxPosition={maxPosition}
          userRole={isAllProjects ? "worker" : userRole}
        />
      )}
      {!isAllProjects && projectId && (
        <InviteMemberDialog open={teamOpen} onOpenChange={setTeamOpen} projectId={projectId} />
      )}
    </div>
  );
}
