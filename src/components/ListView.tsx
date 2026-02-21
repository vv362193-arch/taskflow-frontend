import { useState, useRef, useEffect, useCallback } from "react";
import {
  ChevronDown, ChevronRight, Pencil, ArrowRight, ChevronRight as ChevronRightSm,
} from "lucide-react";
import {
  DndContext, DragStartEvent, DragEndEvent, DragOverEvent,
  PointerSensor, useSensor, useSensors, DragOverlay, useDroppable, useDraggable,
} from "@dnd-kit/core";
import { Task, TaskStatus, TaskPriority, Project } from "@/lib/api";
import { Label } from "@/lib/labels";
import { MemberRole } from "@/hooks/useProjects";
import { cn } from "@/lib/utils";
import { format, isPast, isToday } from "date-fns";
import { validateMove } from "@/lib/workflow";
import { toast } from "@/hooks/use-toast";
import { getProjectColorClass } from "@/components/EditProjectDialog";

interface ListViewProps {
  tasks: Task[];
  memberMap: Record<string, string>;
  labels: Label[];
  userRole: MemberRole;
  onTaskClick: (task: Task) => void;
  onUpdateStatus: (task: Task, newStatus: TaskStatus) => void;
  onUpdatePriority: (task: Task, priority: TaskPriority) => void;
  onDeleteTask: (task: Task) => void;
  projectMap?: Record<string, Project>;
}

const STATUSES: TaskStatus[] = ["todo", "in_progress", "review", "done"];

const STATUS_META: Record<TaskStatus, { label: string; dot: string; badge: string }> = {
  todo:        { label: "To Do",       dot: "bg-zinc-500",  badge: "bg-zinc-700/60 text-zinc-300" },
  in_progress: { label: "In Progress", dot: "bg-blue-500",  badge: "bg-blue-500/20 text-blue-400" },
  review:      { label: "Review",      dot: "bg-yellow-400",badge: "bg-yellow-400/20 text-yellow-400" },
  done:        { label: "Done",        dot: "bg-green-500", badge: "bg-green-500/20 text-green-400" },
};

const PRIORITY_META: Record<TaskPriority, { label: string; dot: string }> = {
  low:    { label: "Low",    dot: "bg-zinc-500" },
  medium: { label: "Medium", dot: "bg-yellow-400" },
  high:   { label: "High",   dot: "bg-orange-500" },
  urgent: { label: "Urgent", dot: "bg-red-500" },
};

function Avatar({ name }: { name: string }) {
  return (
    <span title={name} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[9px] font-semibold text-foreground ring-1 ring-background">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

// ── Status Dropdown ────────────────────────────────────────────────────────────
interface StatusDropdownProps {
  task: Task;
  userRole: MemberRole;
  onUpdateStatus: (task: Task, status: TaskStatus) => void;
}

function StatusDropdown({ task, userRole, onUpdateStatus }: StatusDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const meta = STATUS_META[task.status];

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleSelect = (e: React.MouseEvent, s: TaskStatus) => {
    e.stopPropagation();
    setOpen(false);
    if (s === task.status) return;
    const result = validateMove(task.status, s, userRole);
    if (!result.allowed) {
      toast({ title: "Move not allowed", description: result.message, variant: "destructive" });
      return;
    }
    onUpdateStatus(task, s);
    toast({ title: `Task moved to ${STATUS_META[s].label}` });
  };

  return (
    <div ref={ref} className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-80 flex items-center gap-1", meta.badge)}
      >
        {meta.label}
        <ChevronDown size={10} />
      </button>
      {open && (
        <div
          className="absolute left-0 top-full mt-1 z-[200] min-w-[140px] rounded-lg border border-white/10 py-1 shadow-xl"
          style={{ background: "hsl(240 10% 9%)" }}
        >
          {STATUSES.map((s) => {
            const sm = STATUS_META[s];
            return (
              <button
                key={s}
                onClick={(e) => handleSelect(e, s)}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-1.5 text-xs transition-colors hover:bg-white/5",
                  s === task.status ? "text-foreground font-medium" : "text-muted-foreground"
                )}
              >
                <span className={cn("h-2 w-2 rounded-full shrink-0", sm.dot)} />
                {sm.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Context Menu ───────────────────────────────────────────────────────────────
interface CtxMenuProps {
  x: number;
  y: number;
  task: Task;
  userRole: MemberRole;
  onClose: () => void;
  onEdit: (task: Task) => void;
  onUpdateStatus: (task: Task, status: TaskStatus) => void;
  onUpdatePriority: (task: Task, priority: TaskPriority) => void;
  onDelete: (task: Task) => void;
}

function ContextMenu({ x, y, task, userRole, onClose, onEdit, onUpdateStatus, onUpdatePriority, onDelete }: CtxMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [statusHover, setStatusHover] = useState(false);
  const [priorityHover, setPriorityHover] = useState(false);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const canDelete = userRole === "owner" || userRole === "responsible";

  const handleStatus = (e: React.MouseEvent, s: TaskStatus) => {
    e.stopPropagation();
    onClose();
    if (s === task.status) return;
    const result = validateMove(task.status, s, userRole);
    if (!result.allowed) {
      toast({ title: "Move not allowed", description: result.message, variant: "destructive" });
      return;
    }
    onUpdateStatus(task, s);
    toast({ title: `Task moved to ${STATUS_META[s].label}` });
  };

  const handlePriority = (e: React.MouseEvent, p: TaskPriority) => {
    e.stopPropagation();
    onClose();
    onUpdatePriority(task, p);
  };

  const menuStyle = { background: "hsl(240 10% 9%)" };

  return (
    <div
      ref={ref}
      className="fixed z-[500] min-w-[176px] rounded-lg border border-white/10 py-1 shadow-2xl"
      style={{ left: x, top: y, ...menuStyle }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button
        onClick={() => { onClose(); onEdit(task); }}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-white/5 transition-colors"
      >
        <Pencil size={13} className="text-muted-foreground" />
        Edit task
      </button>

      <div className="my-1 border-t border-white/5" />

      {/* Status submenu */}
      <div className="relative" onMouseEnter={() => setStatusHover(true)} onMouseLeave={() => setStatusHover(false)}>
        <button className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-white/5 transition-colors">
          <ArrowRight size={13} className="text-muted-foreground" />
          Change status
          <ChevronRightSm size={12} className="ml-auto text-muted-foreground" />
        </button>
        {statusHover && (
          <div
            className="absolute left-full top-0 ml-1 min-w-[140px] rounded-lg border border-white/10 py-1 shadow-2xl z-[600]"
            style={menuStyle}
          >
            {STATUSES.map((s) => (
              <button key={s} onClick={(e) => handleStatus(e, s)} className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-white/5 transition-colors", s === task.status ? "text-foreground font-medium" : "text-muted-foreground")}>
                <span className={cn("h-2 w-2 rounded-full", STATUS_META[s].dot)} />
                {STATUS_META[s].label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Priority submenu */}
      <div className="relative" onMouseEnter={() => setPriorityHover(true)} onMouseLeave={() => setPriorityHover(false)}>
        <button className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-white/5 transition-colors">
          <span className={cn("h-2 w-2 rounded-full", PRIORITY_META[task.priority]?.dot || "bg-zinc-500")} />
          Change priority
          <ChevronRightSm size={12} className="ml-auto text-muted-foreground" />
        </button>
        {priorityHover && (
          <div
            className="absolute left-full top-0 ml-1 min-w-[120px] rounded-lg border border-white/10 py-1 shadow-2xl z-[600]"
            style={menuStyle}
          >
            {(["low", "medium", "high", "urgent"] as TaskPriority[]).map((p) => (
              <button key={p} onClick={(e) => handlePriority(e, p)} className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-white/5 transition-colors capitalize", p === task.priority ? "text-foreground font-medium" : "text-muted-foreground")}>
                <span className={cn("h-2 w-2 rounded-full", PRIORITY_META[p].dot)} />
                {PRIORITY_META[p].label}
              </button>
            ))}
          </div>
        )}
      </div>

      {canDelete && (
        <>
          <div className="my-1 border-t border-white/5" />
          <button
            onClick={() => { onClose(); onDelete(task); }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-red-400 hover:bg-white/5 transition-colors"
          >
            Delete task
          </button>
        </>
      )}
    </div>
  );
}

// ── Draggable Task Row ─────────────────────────────────────────────────────────
interface TaskRowProps {
  task: Task;
  memberMap: Record<string, string>;
  labels: Label[];
  userRole: MemberRole;
  onTaskClick: (task: Task) => void;
  onUpdateStatus: (task: Task, status: TaskStatus) => void;
  onUpdatePriority: (task: Task, priority: TaskPriority) => void;
  onDeleteTask: (task: Task) => void;
  isDragging?: boolean;
  project?: Project;
}

function TaskRow({ task, memberMap, labels, userRole, onTaskClick, onUpdateStatus, onUpdatePriority, onDeleteTask, isDragging, project }: TaskRowProps) {
  const [hovered, setHovered] = useState(false);
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);

  const { attributes, listeners, setNodeRef, isDragging: dragging } = useDraggable({ id: task.id });

  const assigneeNames = (task.assignee_ids?.length ? task.assignee_ids : task.assignee_id ? [task.assignee_id] : [])
    .map((id) => memberMap[id]).filter(Boolean);
  const taskLabels = (task.labels || []).map((lid) => labels.find((l) => l.id === lid)).filter(Boolean) as Label[];
  const done = (task.subtasks || []).filter((s) => s.completed).length;
  const total = (task.subtasks || []).length;
  const isOverdue = task.deadline && isPast(new Date(task.deadline)) && task.status !== "done";
  const isDeadlineToday = task.deadline && isToday(new Date(task.deadline));

  const nextStatus = useCallback((): TaskStatus | null => {
    const order: TaskStatus[] = ["todo", "in_progress", "review", "done"];
    const idx = order.indexOf(task.status);
    if (idx === -1 || idx === order.length - 1) return null;
    return order[idx + 1];
  }, [task.status]);

  const handleAdvance = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = nextStatus();
    if (!next) return;
    const result = validateMove(task.status, next, userRole);
    if (!result.allowed) {
      toast({ title: "Move not allowed", description: result.message, variant: "destructive" });
      return;
    }
    onUpdateStatus(task, next);
    toast({ title: `Task moved to ${STATUS_META[next].label}` });
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setCtx({ x: e.clientX, y: e.clientY });
  };

  return (
    <>
      <div
        ref={setNodeRef}
        {...attributes}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onContextMenu={handleContextMenu}
        className={cn(
          "flex w-full items-center gap-3 border-b border-white/5 px-4 py-2.5 transition-all select-none",
          dragging ? "opacity-40" : "hover:bg-white/5",
        )}
        style={{ background: dragging ? undefined : "hsl(240 10% 3.9% / 0.5)" }}
      >
        {/* Drag handle + priority dot */}
        <span
          {...listeners}
          className="h-2 w-2 shrink-0 rounded-full cursor-grab active:cursor-grabbing"
          title={task.priority}
        >
          <span className={cn("block h-2 w-2 rounded-full", PRIORITY_META[task.priority]?.dot || "bg-zinc-500")} />
        </span>

        {/* Title + optional project badge */}
        <button
          className="flex-1 min-w-0 text-left"
          onClick={() => onTaskClick(task)}
        >
          {project && (
            <span className="mb-0.5 flex items-center gap-1 text-[10px] text-zinc-500">
              <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", getProjectColorClass(project.color))} />
              <span className="truncate">{project.name}</span>
            </span>
          )}
          <span className="block truncate text-sm text-foreground hover:text-foreground/80 transition-colors">
            {task.title}
          </span>
        </button>

        {/* Status badge with dropdown */}
        <StatusDropdown task={task} userRole={userRole} onUpdateStatus={onUpdateStatus} />

        {/* Labels */}
        {taskLabels.length > 0 && (
          <div className="hidden sm:flex shrink-0 items-center gap-1">
            {taskLabels.slice(0, 2).map((l) => (
              <span key={l.id} className={cn("rounded-full px-1.5 py-0.5 text-[9px] font-medium", l.bgClass, l.textClass)}>
                {l.name}
              </span>
            ))}
          </div>
        )}

        {/* Assignees */}
        <div className="hidden sm:flex shrink-0 items-center -space-x-1.5">
          {assigneeNames.slice(0, 3).map((name, i) => <Avatar key={i} name={name} />)}
        </div>

        {/* Deadline */}
        <span className={cn(
          "hidden md:block shrink-0 text-xs tabular-nums w-14 text-right",
          isOverdue ? "text-red-400 font-medium" : isDeadlineToday ? "text-yellow-400" : "text-muted-foreground"
        )}>
          {task.deadline ? format(new Date(task.deadline), "MMM d") : ""}
        </span>

        {/* Subtask progress */}
        {total > 0 && (
          <span className="hidden md:block shrink-0 text-xs text-muted-foreground tabular-nums w-8 text-right">
            {done}/{total}
          </span>
        )}

        {/* Hover quick actions */}
        <div className={cn(
          "flex items-center gap-1 shrink-0 transition-opacity duration-150",
          hovered ? "opacity-100" : "opacity-0 pointer-events-none"
        )}>
          <button
            onClick={(e) => { e.stopPropagation(); onTaskClick(task); }}
            title="Edit task"
            className="flex h-6 w-6 items-center justify-center rounded transition-colors"
            style={{ background: "hsl(240 5.9% 18%)" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "hsl(240 5.9% 24%)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "hsl(240 5.9% 18%)")}
          >
            <Pencil size={11} className="text-muted-foreground" />
          </button>
          {nextStatus() && (
            <button
              onClick={handleAdvance}
              title={`Move to ${STATUS_META[nextStatus()!].label}`}
              className="flex h-6 w-6 items-center justify-center rounded transition-colors"
              style={{ background: "hsl(240 5.9% 18%)" }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "hsl(240 5.9% 24%)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "hsl(240 5.9% 18%)")}
            >
              <ArrowRight size={11} className="text-muted-foreground" />
            </button>
          )}
        </div>
      </div>

      {/* Context Menu */}
      {ctx && (
        <ContextMenu
          x={ctx.x}
          y={ctx.y}
          task={task}
          userRole={userRole}
          onClose={() => setCtx(null)}
          onEdit={onTaskClick}
          onUpdateStatus={onUpdateStatus}
          onUpdatePriority={onUpdatePriority}
          onDelete={onDeleteTask}
        />
      )}
    </>
  );
}

// ── Droppable Section ──────────────────────────────────────────────────────────
interface SectionProps {
  status: TaskStatus;
  tasks: Task[];
  memberMap: Record<string, string>;
  labels: Label[];
  userRole: MemberRole;
  isOver: boolean;
  onTaskClick: (task: Task) => void;
  onUpdateStatus: (task: Task, status: TaskStatus) => void;
  onUpdatePriority: (task: Task, priority: TaskPriority) => void;
  onDeleteTask: (task: Task) => void;
  projectMap?: Record<string, Project>;
}

function Section({ status, tasks, memberMap, labels, userRole, isOver, onTaskClick, onUpdateStatus, onUpdatePriority, onDeleteTask, projectMap }: SectionProps) {
  const [open, setOpen] = useState(true);
  const meta = STATUS_META[status];
  const { setNodeRef } = useDroppable({ id: `section-${status}` });

  return (
    <div
      ref={setNodeRef}
      className={cn("transition-colors duration-150", isOver && "bg-primary/5")}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-white/5 transition-colors group"
      >
        <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dot)} />
        <span className="text-sm font-medium text-foreground">{meta.label}</span>
        <span className="text-xs text-muted-foreground ml-1">{tasks.length}</span>
        <span className="ml-auto text-muted-foreground group-hover:text-foreground transition-colors">
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      </button>

      {open && (
        <div className={cn(isOver && "ring-1 ring-inset ring-primary/20 rounded")}>
          {tasks.length === 0 && !isOver && (
            <p className="px-4 py-2 text-xs text-muted-foreground italic">No tasks</p>
          )}
          {isOver && tasks.length === 0 && (
            <div className="mx-4 my-1 h-8 rounded border border-dashed border-primary/30 bg-primary/5" />
          )}
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              memberMap={memberMap}
              labels={labels}
              userRole={userRole}
              onTaskClick={onTaskClick}
              onUpdateStatus={onUpdateStatus}
              onUpdatePriority={onUpdatePriority}
              onDeleteTask={onDeleteTask}
              project={projectMap ? projectMap[task.project_id] : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}


// ── Main ListView ──────────────────────────────────────────────────────────────
export default function ListView({ tasks, memberMap, labels, userRole, onTaskClick, onUpdateStatus, onUpdatePriority, onDeleteTask, projectMap }: ListViewProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const tasksByStatus: Record<TaskStatus, Task[]> = { todo: [], in_progress: [], review: [], done: [] };
  tasks.forEach((t) => { if (tasksByStatus[t.status]) tasksByStatus[t.status].push(t); });

  const handleDragStart = (e: DragStartEvent) => {
    const task = tasks.find((t) => t.id === e.active.id);
    if (task) setActiveTask(task);
  };

  const handleDragOver = (e: DragOverEvent) => {
    setOverId(e.over ? String(e.over.id) : null);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveTask(null);
    setOverId(null);
    if (!e.over || !activeTask) return;
    const overId = String(e.over.id);
    const newStatus = overId.replace("section-", "") as TaskStatus;
    if (!STATUSES.includes(newStatus)) return;
    if (activeTask.status === newStatus) return;

    const result = validateMove(activeTask.status, newStatus, userRole);
    if (!result.allowed) {
      toast({ title: "Move not allowed", description: result.message, variant: "destructive" });
      return;
    }
    onUpdateStatus(activeTask, newStatus);
    toast({ title: `Task moved to ${STATUS_META[newStatus].label}` });
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd} onDragCancel={() => { setActiveTask(null); setOverId(null); }}>
      <div className="flex-1 overflow-y-auto rounded-lg border border-white/5 bg-card/30">
        {/* Header row */}
        <div className="flex items-center gap-3 border-b border-white/5 px-4 py-1.5 sticky top-0 z-10"
          style={{ background: "hsl(240 10% 6%)" }}>
          <span className="w-2 shrink-0" />
          <span className="flex-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Title</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</span>
          <span className="hidden sm:block w-24 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Labels</span>
          <span className="hidden sm:block w-16 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Assignees</span>
          <span className="hidden md:block w-14 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Deadline</span>
          <span className="hidden md:block w-8 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Sub</span>
          <span className="w-14 shrink-0" />
        </div>

        {STATUSES.map((status) => (
          <Section
            key={status}
            status={status}
            tasks={tasksByStatus[status]}
            memberMap={memberMap}
            labels={labels}
            userRole={userRole}
            isOver={overId === `section-${status}`}
            onTaskClick={onTaskClick}
            onUpdateStatus={onUpdateStatus}
            onUpdatePriority={onUpdatePriority}
            onDeleteTask={onDeleteTask}
            projectMap={projectMap}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="flex items-center gap-3 rounded-md border border-primary/20 px-4 py-2.5 shadow-2xl text-sm text-foreground"
            style={{ background: "hsl(240 5.9% 18%)", minWidth: 300 }}>
            <span className={cn("h-2 w-2 rounded-full shrink-0", PRIORITY_META[activeTask.priority]?.dot || "bg-zinc-500")} />
            <span className="flex-1 truncate">{activeTask.title}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
