import { useState, useMemo } from "react";
import { ChevronUp, ChevronDown, Trash2 } from "lucide-react";
import { Task, TaskStatus, TaskPriority, Project } from "@/lib/api";
import { Label } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { format, isPast, isToday } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { getProjectColorClass } from "@/components/EditProjectDialog";

interface TableViewProps {
  tasks: Task[];
  memberMap: Record<string, string>;
  labels: Label[];
  onTaskClick: (task: Task) => void;
  onUpdateTask: (id: string, updates: Partial<Task>) => void;
  onDeleteTasks: (ids: string[]) => void;
  projectId: string;
  projectMap?: Record<string, Project>;
}

type SortKey = "title" | "status" | "priority" | "deadline" | "created_at";
type SortDir = "asc" | "desc";

const STATUS_ORDER: Record<TaskStatus, number> = { todo: 0, in_progress: 1, review: 2, done: 3 };
const PRIORITY_ORDER: Record<TaskPriority, number> = { low: 0, medium: 1, high: 2, urgent: 3 };

const STATUS_META: Record<TaskStatus, { label: string; cls: string }> = {
  todo:        { label: "To Do",       cls: "bg-zinc-700/60 text-zinc-300" },
  in_progress: { label: "In Progress", cls: "bg-blue-500/20 text-blue-400" },
  review:      { label: "Review",      cls: "bg-yellow-400/20 text-yellow-400" },
  done:        { label: "Done",        cls: "bg-green-500/20 text-green-400" },
};
const PRIORITY_DOT: Record<string, string> = {
  low: "bg-zinc-500", medium: "bg-yellow-400", high: "bg-orange-500", urgent: "bg-red-500",
};

function Avatar({ name }: { name: string }) {
  return (
    <span title={name} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[9px] font-semibold text-foreground ring-1 ring-background">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <ChevronDown size={12} className="opacity-30" />;
  return dir === "asc" ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />;
}

export default function TableView({ tasks, memberMap, labels, onTaskClick, onUpdateTask, onDeleteTasks, projectId, projectMap }: TableViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const sorted = useMemo(() => {
    return [...tasks].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "title") cmp = a.title.localeCompare(b.title);
      else if (sortKey === "status") cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      else if (sortKey === "priority") cmp = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      else if (sortKey === "deadline") {
        const da = a.deadline ? new Date(a.deadline).getTime() : Infinity;
        const db = b.deadline ? new Date(b.deadline).getTime() : Infinity;
        cmp = da - db;
      } else if (sortKey === "created_at") {
        cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [tasks, sortKey, sortDir]);

  const allSelected = selected.size === sorted.length && sorted.length > 0;
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(sorted.map((t) => t.id)));
  };
  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectedArr = Array.from(selected);

  const handleBulkStatus = (status: string) => {
    selectedArr.forEach((id) => onUpdateTask(id, { status: status as TaskStatus }));
    setSelected(new Set());
  };
  const handleBulkPriority = (priority: string) => {
    selectedArr.forEach((id) => onUpdateTask(id, { priority: priority as TaskPriority }));
    setSelected(new Set());
  };
  const handleBulkDelete = () => {
    onDeleteTasks(selectedArr);
    setSelected(new Set());
  };

  const thCls = "px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap cursor-pointer select-none hover:text-foreground transition-colors";

  return (
    <div className="flex-1 flex flex-col overflow-hidden rounded-lg border border-white/5">
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10" style={{ background: "hsl(240 10% 6%)" }}>
            <tr className="border-b border-white/10">
              <th className="w-10 px-3 py-2">
                <Checkbox checked={allSelected} onCheckedChange={toggleAll} className="border-white/20" />
              </th>
              <th className={thCls} onClick={() => handleSort("title")}>
                <span className="flex items-center gap-1">Title <SortIcon active={sortKey === "title"} dir={sortDir} /></span>
              </th>
              {projectMap && (
                <th className={cn(thCls, "hidden sm:table-cell")}>Project</th>
              )}
              <th className={thCls} onClick={() => handleSort("status")}>
                <span className="flex items-center gap-1">Status <SortIcon active={sortKey === "status"} dir={sortDir} /></span>
              </th>
              <th className={thCls} onClick={() => handleSort("priority")}>
                <span className="flex items-center gap-1">Priority <SortIcon active={sortKey === "priority"} dir={sortDir} /></span>
              </th>
              <th className={cn(thCls, "hidden sm:table-cell")}>Assignees</th>
              <th className={cn(thCls, "hidden md:table-cell")}>Labels</th>
              <th className={thCls} onClick={() => handleSort("deadline")}>
                <span className="flex items-center gap-1">Deadline <SortIcon active={sortKey === "deadline"} dir={sortDir} /></span>
              </th>
              <th className={cn(thCls, "hidden lg:table-cell")}>Sub</th>
              <th className={thCls} onClick={() => handleSort("created_at")}>
                <span className="flex items-center gap-1">Created <SortIcon active={sortKey === "created_at"} dir={sortDir} /></span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">No tasks match your filters.</td>
              </tr>
            )}
            {sorted.map((task) => {
              const isSelected = selected.has(task.id);
              const assigneeNames = (task.assignee_ids?.length ? task.assignee_ids : task.assignee_id ? [task.assignee_id] : [])
                .map((id) => memberMap[id]).filter(Boolean);
              const taskLabels = (task.labels || []).map((lid) => labels.find((l) => l.id === lid)).filter(Boolean) as Label[];
              const done = (task.subtasks || []).filter((s) => s.completed).length;
              const total = (task.subtasks || []).length;
              const isOverdue = task.deadline && isPast(new Date(task.deadline)) && task.status !== "done";
              const isDeadlineToday = task.deadline && isToday(new Date(task.deadline));
              const sm = STATUS_META[task.status];

              return (
                <tr
                  key={task.id}
                  className={cn(
                    "border-b border-white/5 transition-colors cursor-pointer",
                    isSelected ? "bg-primary/5" : "hover:bg-white/5"
                  )}
                  onClick={() => onTaskClick(task)}
                >
                  <td className="w-10 px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleOne(task.id)}
                      className="border-white/20"
                    />
                  </td>
                  <td className="px-3 py-2.5 max-w-[220px]">
                    <span className="block truncate text-sm text-foreground">{task.title}</span>
                  </td>
                  {projectMap && (() => {
                    const proj = projectMap[task.project_id];
                    return (
                      <td className="hidden sm:table-cell px-3 py-2.5 whitespace-nowrap">
                        {proj ? (
                          <span className="flex items-center gap-1.5">
                            <span className={cn("h-2 w-2 rounded-full shrink-0", getProjectColorClass(proj.color))} />
                            <span className="text-xs text-foreground truncate max-w-[100px]">{proj.name}</span>
                          </span>
                        ) : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                    );
                  })()}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", sm.cls)}>
                      {sm.label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="flex items-center gap-1.5">
                      <span className={cn("h-2 w-2 rounded-full shrink-0", PRIORITY_DOT[task.priority])} />
                      <span className="text-xs text-foreground capitalize">{task.priority}</span>
                    </span>
                  </td>
                  <td className="hidden sm:table-cell px-3 py-2.5">
                    <div className="flex items-center -space-x-1.5">
                      {assigneeNames.slice(0, 3).map((name, i) => <Avatar key={i} name={name} />)}
                    </div>
                  </td>
                  <td className="hidden md:table-cell px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {taskLabels.slice(0, 2).map((l) => (
                        <span key={l.id} className={cn("rounded-full px-1.5 py-0.5 text-[9px] font-medium", l.bgClass, l.textClass)}>
                          {l.name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className={cn(
                      "text-xs tabular-nums",
                      isOverdue ? "text-red-400 font-medium" :
                      isDeadlineToday ? "text-yellow-400" :
                      "text-muted-foreground"
                    )}>
                      {task.deadline ? format(new Date(task.deadline), "MMM d, yyyy") : "—"}
                    </span>
                  </td>
                  <td className="hidden lg:table-cell px-3 py-2.5 whitespace-nowrap">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {total > 0 ? `${done}/${total}` : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {format(new Date(task.created_at), "MMM d")}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 border-t border-white/10 px-4 py-2.5 animate-in slide-in-from-bottom-2 duration-150"
          style={{ background: "hsl(240 10% 6%)" }}>
          <span className="text-sm font-medium text-foreground">
            {selected.size} selected
          </span>
          <div className="h-4 w-px bg-white/10" />
          <Select onValueChange={handleBulkStatus}>
            <SelectTrigger className="h-7 w-36 text-xs border-white/10 bg-white/5">
              <SelectValue placeholder="Change Status" />
            </SelectTrigger>
            <SelectContent>
              {(["todo", "in_progress", "review", "done"] as TaskStatus[]).map((s) => (
                <SelectItem key={s} value={s} className="text-xs">{STATUS_META[s].label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select onValueChange={handleBulkPriority}>
            <SelectTrigger className="h-7 w-36 text-xs border-white/10 bg-white/5">
              <SelectValue placeholder="Change Priority" />
            </SelectTrigger>
            <SelectContent>
              {(["low", "medium", "high", "urgent"] as TaskPriority[]).map((p) => (
                <SelectItem key={p} value={p} className="text-xs capitalize">{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex-1" />
          <Button size="sm" variant="destructive" className="h-7 text-xs gap-1" onClick={handleBulkDelete}>
            <Trash2 size={12} /> Delete
          </Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSelected(new Set())}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
