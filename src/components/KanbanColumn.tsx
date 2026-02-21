import { useDroppable } from "@dnd-kit/core";
import { Task } from "@/hooks/useTasks";
import DraggableTaskCard from "@/components/DraggableTaskCard";
import { Plus } from "lucide-react";

const statusDot: Record<string, string> = {
  todo: "bg-muted-foreground",
  in_progress: "bg-blue-500",
  review: "bg-amber-500",
  done: "bg-green-500",
};

const statusLabel: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

interface Props {
  status: string;
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  memberMap: Record<string, string>;
  isOverColumn?: boolean;
  activeTaskId?: string | null;
  isFiltered?: boolean;
  density?: "comfortable" | "compact";
  label?: string;
}

export default function KanbanColumn({
  status,
  tasks,
  onTaskClick,
  memberMap,
  isOverColumn,
  activeTaskId,
  isFiltered,
  density = "comfortable",
  label,
}: Props) {
  const { setNodeRef } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-xl border transition-colors duration-100 min-h-[200px] ${
        density === "compact" ? "p-2" : "p-3"
      } ${
        isOverColumn
          ? "border-primary/40 bg-primary/[0.07] shadow-[inset_0_0_24px_hsl(var(--primary)/0.05)]"
          : "border-border bg-muted/30"
      }`}
    >
      <div className={`flex items-center gap-2 ${density === "compact" ? "mb-2" : "mb-3"}`}>
        <div className={`h-2 w-2 rounded-full ${statusDot[status] || "bg-muted-foreground"}`} />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label || statusLabel[status] || status}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">{tasks.length}</span>
      </div>

      <div className="flex flex-1 flex-col gap-2">
        {tasks.map((task) => (
          <DraggableTaskCard
            key={task.id}
            task={task}
            onClick={() => onTaskClick(task)}
            assigneeNames={(task.assignee_ids || []).map((id) => memberMap[id]).filter(Boolean)}
            isDragging={activeTaskId === task.id}
            compact={density === "compact"}
          />
        ))}

        {tasks.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8">
            <Plus size={16} className="text-muted-foreground/30" />
            <p className="text-xs text-muted-foreground/30">
              {isFiltered ? "No matching tasks" : "Drop tasks here"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
