import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useProjects, useProjectMembers, useCurrentUserRole } from "@/hooks/useProjects";
import { useQuery } from "@tanstack/react-query";
import { tasksApi, Task } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Plus, FolderKanban, Pencil, Calendar, AlertTriangle, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format, isPast, parseISO, differenceInCalendarDays } from "date-fns";
import { cn } from "@/lib/utils";
import CreateProjectDialog from "@/components/CreateProjectDialog";
import EditProjectDialog, { getProjectColorClass } from "@/components/EditProjectDialog";
import { Project } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

// ── Color accent bar classes ─────────────────────────────────────────────────
const COLOR_BAR: Record<string, string> = {
  indigo:  "from-indigo-500 to-violet-500",
  emerald: "from-emerald-500 to-teal-500",
  amber:   "from-amber-500 to-orange-400",
  red:     "from-red-500 to-rose-500",
  pink:    "from-pink-500 to-fuchsia-500",
  cyan:    "from-cyan-500 to-sky-500",
};

function DeadlineBadge({ deadline }: { deadline?: string | null }) {
  if (!deadline) return null;
  const date = parseISO(deadline);
  const overdue = isPast(date);
  const daysLeft = differenceInCalendarDays(date, new Date());

  return (
    <span className={cn(
      "flex items-center gap-1 text-[10px] font-medium",
      overdue ? "text-red-400" : daysLeft <= 3 ? "text-amber-400" : "text-zinc-500"
    )}>
      {overdue ? <AlertTriangle size={9} /> : <Calendar size={9} />}
      {overdue
        ? `Overdue · ${format(date, "MMM d")}`
        : daysLeft === 0
        ? "Due today"
        : daysLeft === 1
        ? "Due tomorrow"
        : `Due ${format(date, "MMM d")}`
      }
    </span>
  );
}

function ProjectCard({
  project,
  onClick,
  onEdit,
}: {
  project: Project;
  onClick: () => void;
  onEdit: (e: React.MouseEvent) => void;
}) {
  const { data: rawMembers } = useProjectMembers(project.id);
  const members = Array.isArray(rawMembers) ? rawMembers : [];
  const { data: tasks = [] } = useQuery<Task[]>({
    queryKey: ["tasks", project.id],
    queryFn: async () => {
      const { data } = await tasksApi.list(project.id);
      return data;
    },
  });

  const done = tasks.filter((t) => t.status === "done").length;
  const pct = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
  const barClass = COLOR_BAR[project.color || "indigo"] || COLOR_BAR.indigo;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition-all duration-200 hover:border-border/80 hover:shadow-lg hover:shadow-black/10 hover:-translate-y-0.5">
      {/* Color accent bar */}
      <div className={cn("absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r", barClass)} />

      {/* Edit button — visible on hover */}
      <button
        onClick={onEdit}
        className="absolute right-3 top-4 z-10 flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground opacity-0 transition-all hover:bg-accent hover:text-foreground group-hover:opacity-100"
        title="Edit project"
      >
        <Pencil size={12} />
      </button>

      {/* Card body — clicking navigates */}
      <button onClick={onClick} className="flex-1 p-5 pt-6 text-left w-full">
        <h3 className="pr-8 text-base font-semibold text-foreground leading-snug text-left">{project.name}</h3>
        {project.description && (
          <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground leading-snug">{project.description}</p>
        )}

        {/* Deadline */}
        <div className="mt-2.5">
          <DeadlineBadge deadline={project.deadline} />
        </div>

        {/* Progress */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
            <span className="flex items-center gap-1"><Users size={10} /> {members.length} member{members.length !== 1 ? "s" : ""}</span>
            <span>{tasks.length} task{tasks.length !== 1 ? "s" : ""} · {pct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={cn("h-full rounded-full bg-gradient-to-r transition-all duration-500", barClass)}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Member avatars */}
        <div className="mt-3 flex">
          {members.slice(0, 5).map((m, i) => (
            <div
              key={m.id}
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-secondary text-[10px] font-semibold text-foreground",
                i > 0 && "-ml-1.5"
              )}
              title={m.profile?.name}
            >
              {m.profile?.name?.charAt(0)?.toUpperCase() || "?"}
            </div>
          ))}
          {members.length > 5 && (
            <div className="-ml-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-medium text-muted-foreground">
              +{members.length - 5}
            </div>
          )}
        </div>
      </button>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5 pt-6 space-y-3">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-3/4" />
      <div className="pt-2 space-y-1.5">
        <Skeleton className="h-1.5 w-full" />
      </div>
      <div className="flex mt-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className={cn("h-6 w-6 rounded-full", i > 0 && "-ml-1.5")} />
        ))}
      </div>
    </div>
  );
}

// ── Edit wrapper to get owner info ───────────────────────────────────────────
function EditWrapper({
  project,
  open,
  onOpenChange,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user } = useAuth();
  const isOwner = project.owner_id === user?.id;
  return (
    <EditProjectDialog
      project={project}
      open={open}
      onOpenChange={onOpenChange}
      isOwner={isOwner}
    />
  );
}

export default function Projects() {
  const [createOpen, setCreateOpen] = useState(false);
  const [editProject, setEditProject] = useState<Project | null>(null);
  const { data: projects = [], isLoading } = useProjects();
  const navigate = useNavigate();

  return (
    <div className="p-8 page-enter">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage your projects and teams.</p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus size={14} /> New Project
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", maxWidth: "1200px" }}>
          {Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 py-20 gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
            <FolderKanban size={20} className="text-muted-foreground" />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">No projects yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Create one to get started.</p>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus size={14} /> Create Project
          </Button>
        </div>
      ) : (
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", maxWidth: "1200px" }}>
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onClick={() => navigate(`/board/${p.id}`)}
              onEdit={(e) => { e.stopPropagation(); setEditProject(p); }}
            />
          ))}
        </div>
      )}

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />

      {editProject && (
        <EditWrapper
          project={editProject}
          open={!!editProject}
          onOpenChange={(v) => { if (!v) setEditProject(null); }}
        />
      )}
    </div>
  );
}
