import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useProjects, Project } from "@/hooks/useProjects";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi, tasksApi, activitiesApi, Task, ActivityEvent as ApiActivityEvent } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import {
  AlertTriangle, Calendar, Plus, ArrowRight,
  CheckCircle2, TrendingUp, Layers, ChevronRight,
} from "lucide-react";
import {
  format, isPast, differenceInCalendarDays, formatDistanceToNow,
} from "date-fns";

/** Parse "YYYY-MM-DD" as local date (not UTC) */
function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}
import { Skeleton } from "@/components/ui/skeleton";
import { useMemo, useEffect, useState, useRef } from "react";
import { getActivities, ActivityEvent } from "@/lib/activity";

const USE_REAL_API = !!import.meta.env.VITE_API_URL;
import { cn } from "@/lib/utils";
import CreateProjectDialog from "@/components/CreateProjectDialog";
import TaskDialog from "@/components/TaskDialog";
import { useProjectMembers, useCurrentUserRole } from "@/hooks/useProjects";
import DashboardCalendar from "@/components/DashboardCalendar";

// ── Animated count-up ────────────────────────────────────────────────────────
function AnimatedNumber({ value, duration = 500 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const start = prev.current;
    const diff = value - start;
    if (diff === 0) return;
    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + diff * eased));
      if (progress < 1) requestAnimationFrame(tick);
      else prev.current = value;
    };
    requestAnimationFrame(tick);
  }, [value, duration]);
  return <>{display}</>;
}

// ── Skeleton helpers ─────────────────────────────────────────────────────────
function StatSkeleton() {
  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5">
      <Skeleton className="h-3 w-20 mb-3" />
      <Skeleton className="h-8 w-12" />
      <div className="absolute bottom-0 left-0 h-0.5 w-full bg-white/5" />
    </div>
  );
}


// ── Priority dot ─────────────────────────────────────────────────────────────
const PRIORITY_DOT: Record<string, string> = {
  urgent: "bg-red-500",
  high: "bg-orange-500",
  medium: "bg-blue-500",
  low: "bg-zinc-500",
};

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  todo:        { bg: "bg-muted",             text: "text-muted-foreground",  label: "To Do" },
  in_progress: { bg: "bg-blue-500/15",      text: "text-blue-400",  label: "In Progress" },
  review:      { bg: "bg-amber-500/15",     text: "text-amber-400", label: "Review"      },
  done:        { bg: "bg-emerald-500/15",   text: "text-emerald-400", label: "Done"      },
};

const ACTION_ICONS: Record<string, string> = {
  task_created:    "✦",
  task_moved:      "→",
  task_assigned:   "👤",
  task_completed:  "✓",
  comment_added:   "💬",
  member_invited:  "✉",
  subtask_completed: "☑",
};

// (DeadlineStrip and TaskRow removed — replaced by DashboardCalendar)

// ── OpenTaskPanel helper (wraps TaskDialog in side panel mode) ────────────────
interface OpenTaskState {
  task: Task;
  projectId: string;
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user } = useAuth();
  const { data: projects = [], isLoading: projectsLoading } = useProjects();
  const navigate = useNavigate();

  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [openTask, setOpenTask] = useState<OpenTaskState | null>(null);
  const [activities, setActivities] = useState<(ActivityEvent | ApiActivityEvent)[]>([]);

  useEffect(() => {
    if (USE_REAL_API) {
      activitiesApi.list({ limit: 8 })
        .then(({ data }) => setActivities(data))
        .catch(() => setActivities([]));
    } else {
      const load = () => setActivities(getActivities().slice(0, 8));
      load();
      window.addEventListener("taskflow_activity_updated", load);
      return () => window.removeEventListener("taskflow_activity_updated", load);
    }
  }, []);

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const { data } = await dashboardApi.stats();
      return data;
    },
    enabled: !!user,
  });

  const { data: allTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ["all-project-tasks", projects.map((p) => p.id).join(",")],
    queryFn: async () => {
      const results = await Promise.all(
        projects.map((p) => tasksApi.list(p.id).then((r) => r.data))
      );
      return results.flat();
    },
    enabled: projects.length > 0,
  });

  const isLoading = projectsLoading || statsLoading;
  const firstName = user?.name?.split(" ")[0] || "there";

  // Project map for quick lookup
  const projectMap = useMemo(() => {
    const m: Record<string, string> = {};
    projects.forEach((p) => { m[p.id] = p.name; });
    return m;
  }, [projects]);

  // Project stats
  const projectStats = useMemo(() => {
    return projects.map((p) => {
      const pTasks = allTasks.filter((t) => t.project_id === p.id);
      const done = pTasks.filter((t) => t.status === "done").length;
      const pct = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0;
      return { ...p, taskCount: pTasks.length, doneCnt: done, pct };
    });
  }, [projects, allTasks]);

  const statCards = [
    {
      label: "My Tasks",
      value: stats?.myTasks ?? 0,
      icon: <Layers size={16} />,
      accent: "from-indigo-500/20 to-transparent",
      bar: "bg-primary",
      trend: null,
    },
    {
      label: "In Progress",
      value: stats?.inProgress ?? 0,
      icon: <TrendingUp size={16} />,
      accent: "from-blue-500/20 to-transparent",
      bar: "bg-blue-500",
      trend: null,
    },
    {
      label: "Completed",
      value: stats?.completed ?? 0,
      icon: <CheckCircle2 size={16} />,
      accent: "from-emerald-500/20 to-transparent",
      bar: "bg-emerald-500",
      trend: null,
    },
    {
      label: "Overdue",
      value: stats?.overdue ?? 0,
      icon: <AlertTriangle size={16} />,
      accent: "from-red-500/20 to-transparent",
      bar: "bg-red-500",
      trend: null,
    },
  ];

  // For task dialog: need members and role for the open task's project
  const openProjectId = openTask?.task.project_id;

  return (
    <div className="p-6 lg:p-8 page-enter min-h-full">

      {/* ── Header + Quick Actions ───────────────────────────────── */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Welcome back, <span className="text-primary">{firstName}</span> 👋
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Here's your personal command center.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              const firstProject = projects[0];
              if (firstProject) navigate(`/board/${firstProject.id}`);
              window.dispatchEvent(new CustomEvent("taskflow:new-task"));
            }}
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-primary/90 transition-colors"
          >
            <Plus size={14} /> New Task
          </button>
          <button
            onClick={() => setCreateProjectOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-secondary border border-border px-3.5 py-2 text-sm font-medium text-foreground hover:bg-accent transition-colors"
          >
            <Plus size={14} /> New Project
          </button>
          {projects[0] && (
            <button
              onClick={() => navigate(`/board/${projects[0].id}`)}
              className="flex items-center gap-1.5 rounded-lg bg-secondary border border-border px-3.5 py-2 text-sm font-medium text-foreground hover:bg-accent transition-colors"
            >
              View Board <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>

      {/* ── Stats row ───────────────────────────────────────────── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <StatSkeleton key={i} />)
          : statCards.map((s, i) => (
              <div
                key={s.label}
                className={cn(
                  "relative overflow-hidden rounded-xl border border-border bg-card p-5 transition-all duration-200",
                  "hover:border-border/80 hover:shadow-lg hover:shadow-black/10"
                )}
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className={cn("absolute inset-0 bg-gradient-to-br opacity-60", s.accent)} />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</p>
                    <span className="text-muted-foreground/60">{s.icon}</span>
                  </div>
                  <p className="text-3xl font-bold text-foreground tabular-nums leading-none">
                    <AnimatedNumber value={typeof s.value === "number" ? s.value : 0} />
                  </p>
                </div>
                <div className={cn("absolute bottom-0 left-0 h-0.5 w-full", s.bar)} />
              </div>
            ))}
      </div>

      {/* ── Two-column layout ───────────────────────────────────── */}
      <div className="grid gap-6 lg:grid-cols-[65%_1fr]">

        {/* Left: Calendar (65%) */}
        <div>
          {tasksLoading || projectsLoading ? (
            <div className="rounded-xl border border-border bg-card p-6">
              <Skeleton className="h-6 w-40 mb-4" />
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 35 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-lg" />
                ))}
              </div>
            </div>
          ) : (
            <DashboardCalendar
              tasks={allTasks}
              projects={projects}
              userId={user?.id || ""}
              projectMap={projectMap}
              onOpenTask={(task) => setOpenTask({ task, projectId: task.project_id })}
              onNavigateToBoard={(pid) => navigate(`/board/${pid}`)}
            />
          )}
        </div>

        {/* Right: Recent Activity + My Projects (35%) */}
        <div className="space-y-4">

          {/* Recent Activity */}
          <div className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">Recent Activity</h2>
              <button
                onClick={() => navigate("/activity")}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                View all <ChevronRight size={12} />
              </button>
            </div>
            <div className="px-4 py-3 space-y-3">
              {activities.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No activity yet.</p>
              ) : (
                activities.map((ev) => (
                  <div key={ev.id} className="flex gap-2.5 group">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary mt-0.5">
                      {ev.userInitial}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-foreground/80 leading-snug line-clamp-2">{ev.details}</p>
                      <p className="text-[10px] text-zinc-600 mt-0.5">
                        {formatDistanceToNow(new Date(ev.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                    <span className="shrink-0 text-base leading-none mt-0.5 opacity-40">
                      {ACTION_ICONS[ev.action] || "·"}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* My Projects */}
          <div className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">My Projects</h2>
              <button
                onClick={() => navigate("/projects")}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                All <ChevronRight size={12} />
              </button>
            </div>
            <div className="py-1.5">
              {projectsLoading ? (
                <div className="px-4 space-y-3 py-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="space-y-1.5">
                      <Skeleton className="h-3 w-28" />
                      <Skeleton className="h-1.5 w-full" />
                    </div>
                  ))}
                </div>
              ) : projectStats.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No projects yet.</p>
              ) : (
                projectStats.slice(0, 6).map((p) => {
                  const isOverdue = p.deadline && isPast(parseLocalDate(p.deadline));
                  const daysLeft = p.deadline ? differenceInCalendarDays(parseLocalDate(p.deadline), new Date()) : null;
                  return (
                    <button
                      key={p.id}
                      onClick={() => navigate(`/board/${p.id}`)}
                      className="flex w-full flex-col gap-1 px-4 py-2.5 text-left hover:bg-accent/50 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground truncate group-hover:text-white transition-colors">
                          {p.name}
                        </span>
                        <span className="text-xs text-muted-foreground shrink-0">{p.pct}%</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Progress value={p.pct} className="h-1 flex-1" />
                        <span className="text-[10px] text-muted-foreground/60 shrink-0">{p.doneCnt}/{p.taskCount}</span>
                      </div>
                      {p.deadline && (
                        <span className={cn(
                          "flex items-center gap-1 text-[10px] font-medium mt-0.5",
                          isOverdue ? "text-red-400" : daysLeft !== null && daysLeft <= 3 ? "text-amber-400" : "text-zinc-600"
                        )}>
                          {isOverdue ? <AlertTriangle size={9} /> : <Calendar size={9} />}
                          {isOverdue
                            ? `Overdue · ${format(parseLocalDate(p.deadline!), "MMM d")}`
                            : daysLeft === 0 ? "Due today"
                            : daysLeft === 1 ? "Due tomorrow"
                            : `${daysLeft}d remaining · ${format(parseLocalDate(p.deadline!), "MMM d")}`}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Dialogs ─────────────────────────────────────────────── */}
      <CreateProjectDialog open={createProjectOpen} onOpenChange={setCreateProjectOpen} />

      {openTask && openProjectId && (
        <TaskPanelWrapper
          task={openTask.task}
          projectId={openProjectId}
          projects={projects}
          onClose={() => setOpenTask(null)}
        />
      )}
    </div>
  );
}

// ── Thin wrapper to get members/role for the task's project ──────────────────
function TaskPanelWrapper({
  task,
  projectId,
  projects,
  onClose,
}: {
  task: Task;
  projectId: string;
  projects: Project[];
  onClose: () => void;
}) {
  const { data: members = [] } = useProjectMembers(projectId);
  const userRole = useCurrentUserRole(projectId);
  const allTasks = useQuery({
    queryKey: ["all-project-tasks-pos", projectId],
    queryFn: async () => {
      const { data } = await tasksApi.list(projectId);
      return data;
    },
  });
  const maxPosition = Math.max(0, ...(allTasks.data || []).map((t: Task) => t.position));

  return (
    <TaskDialog
      open={true}
      onOpenChange={(v) => { if (!v) onClose(); }}
      projectId={projectId}
      task={task}
      members={members}
      maxPosition={maxPosition}
      userRole={userRole}
    />
  );
}
