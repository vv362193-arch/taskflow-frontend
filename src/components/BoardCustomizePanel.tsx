import { useState, useRef, useEffect } from "react";
import { Settings2, GripVertical, Check, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { TaskStatus, TaskPriority } from "@/lib/api";

export type GroupBy = "status" | "priority" | "assignee";
export type CardDensity = "comfortable" | "compact";

export interface BoardSettings {
  hiddenStatuses: TaskStatus[];
  columnOrder: TaskStatus[];
  density: CardDensity;
  groupBy: GroupBy;
}

const DEFAULT_COLUMN_ORDER: TaskStatus[] = ["todo", "in_progress", "review", "done"];

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

const STATUS_DOTS: Record<TaskStatus, string> = {
  todo: "bg-muted-foreground",
  in_progress: "bg-blue-500",
  review: "bg-amber-500",
  done: "bg-green-500",
};

export function getDefaultBoardSettings(): BoardSettings {
  return {
    hiddenStatuses: [],
    columnOrder: [...DEFAULT_COLUMN_ORDER],
    density: "comfortable",
    groupBy: "status",
  };
}

export function loadBoardSettings(projectId: string): BoardSettings {
  try {
    const raw = localStorage.getItem(`taskflow_board_settings_${projectId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        hiddenStatuses: parsed.hiddenStatuses || [],
        columnOrder: parsed.columnOrder || [...DEFAULT_COLUMN_ORDER],
        density: parsed.density || "comfortable",
        groupBy: parsed.groupBy || "status",
      };
    }
  } catch {}
  return getDefaultBoardSettings();
}

export function saveBoardSettings(projectId: string, settings: BoardSettings) {
  try {
    localStorage.setItem(`taskflow_board_settings_${projectId}`, JSON.stringify(settings));
  } catch {}
}

interface Props {
  projectId: string;
  settings: BoardSettings;
  onChange: (s: BoardSettings) => void;
}

export default function BoardCustomizePanel({ projectId, settings, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const update = (partial: Partial<BoardSettings>) => {
    const next = { ...settings, ...partial };
    onChange(next);
    saveBoardSettings(projectId, next);
  };

  const toggleHidden = (status: TaskStatus) => {
    const current = settings.hiddenStatuses;
    if (current.includes(status)) {
      update({ hiddenStatuses: current.filter((s) => s !== status) });
    } else {
      const visibleCount = settings.columnOrder.filter((s) => !current.includes(s)).length;
      if (visibleCount <= 1) {
        import("@/hooks/use-toast").then(({ toast }) => {
          toast({ title: "At least one column must be visible", variant: "destructive" });
        });
        return;
      }
      update({ hiddenStatuses: [...current, status] });
    }
  };

  // Drag-to-reorder column order
  const handleDragStart = (idx: number) => setDraggingIdx(idx);
  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    setDragOverIdx(idx);
  };
  const handleDrop = (idx: number) => {
    if (draggingIdx === null || draggingIdx === idx) {
      setDraggingIdx(null);
      setDragOverIdx(null);
      return;
    }
    const newOrder = [...settings.columnOrder];
    const [moved] = newOrder.splice(draggingIdx, 1);
    newOrder.splice(idx, 0, moved);
    update({ columnOrder: newOrder });
    setDraggingIdx(null);
    setDragOverIdx(null);
  };
  const handleDragEnd = () => { setDraggingIdx(null); setDragOverIdx(null); };

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        title="Customize board"
        className={cn(
          "flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border transition-colors",
          open
            ? "bg-secondary border-border text-foreground"
            : "bg-secondary border-border text-muted-foreground hover:text-foreground"
        )}
      >
        <Settings2 size={13} />
        <span className="hidden sm:inline">Customize</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-72 rounded-xl border border-border bg-popover shadow-2xl overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <p className="text-xs font-semibold text-foreground uppercase tracking-wider">Board Settings</p>
          </div>

          {/* Group by */}
          <div className="px-4 py-3 border-b border-border">
            <p className="text-xs font-medium text-muted-foreground mb-2">Group by</p>
            <div className="flex rounded-lg bg-secondary p-0.5 gap-0.5">
              {(["status", "priority", "assignee"] as GroupBy[]).map((g) => (
                <button
                  key={g}
                  onClick={() => update({ groupBy: g })}
                  className={cn(
                    "flex-1 rounded-md px-2 py-1 text-xs font-medium capitalize transition-colors",
                    settings.groupBy === g
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Card density */}
          <div className="px-4 py-3 border-b border-border">
            <p className="text-xs font-medium text-muted-foreground mb-2">Card density</p>
            <div className="flex rounded-lg bg-secondary p-0.5 gap-0.5">
              {(["comfortable", "compact"] as CardDensity[]).map((d) => (
                <button
                  key={d}
                  onClick={() => update({ density: d })}
                  className={cn(
                    "flex-1 rounded-md px-2 py-1 text-xs font-medium capitalize transition-colors",
                    settings.density === d
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Column visibility (only relevant for status grouping) */}
          {settings.groupBy === "status" && (
            <div className="px-4 py-3 border-b border-border">
              <p className="text-xs font-medium text-muted-foreground mb-2">Column visibility</p>
              <div className="space-y-1">
                {settings.columnOrder.map((status) => {
                  const hidden = settings.hiddenStatuses.includes(status);
                  return (
                    <button
                      key={status}
                      onClick={() => toggleHidden(status)}
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent/50 transition-colors"
                    >
                      <div className={cn("h-2 w-2 rounded-full shrink-0", STATUS_DOTS[status])} />
                      <span className={cn("flex-1 text-left text-sm", hidden ? "text-muted-foreground line-through" : "text-foreground")}>
                        {STATUS_LABELS[status]}
                      </span>
                      {hidden ? (
                        <EyeOff size={13} className="text-muted-foreground" />
                      ) : (
                        <Eye size={13} className="text-muted-foreground" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Column order (drag to reorder) - only for status grouping */}
          {settings.groupBy === "status" && (
            <div className="px-4 py-3">
              <p className="text-xs font-medium text-muted-foreground mb-2">Column order</p>
              <div className="space-y-1">
                {settings.columnOrder.map((status, idx) => (
                  <div
                    key={status}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDrop={() => handleDrop(idx)}
                    onDragEnd={handleDragEnd}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2 py-1.5 cursor-grab transition-all",
                      draggingIdx === idx ? "opacity-40" : "opacity-100",
                      dragOverIdx === idx && draggingIdx !== idx ? "bg-primary/10 border border-primary/30" : "hover:bg-accent/40 border border-transparent"
                    )}
                  >
                    <GripVertical size={13} className="text-muted-foreground shrink-0" />
                    <div className={cn("h-2 w-2 rounded-full shrink-0", STATUS_DOTS[status])} />
                    <span className="text-sm text-foreground">{STATUS_LABELS[status]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reset to default */}
          <div className="px-4 py-3 border-t border-border">
            <button
              onClick={() => {
                const defaults = getDefaultBoardSettings();
                onChange(defaults);
                saveBoardSettings(projectId, defaults);
              }}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Reset to default
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
