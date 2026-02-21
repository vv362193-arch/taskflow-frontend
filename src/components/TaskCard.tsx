import { Task } from "@/hooks/useTasks";
import { useLabels, Label } from "@/hooks/useLabels";
import { Calendar, AlertTriangle, Paperclip } from "lucide-react";
import { format, isPast, parseISO } from "date-fns";

const priorityColors: Record<string, string> = {
  low: "border-l-muted-foreground",
  medium: "border-l-blue-500",
  high: "border-l-orange-500",
  urgent: "border-l-red-500",
};

const priorityBadge: Record<string, { bg: string; text: string }> = {
  low: { bg: "bg-muted", text: "text-muted-foreground" },
  medium: { bg: "bg-blue-500/15", text: "text-blue-400" },
  high: { bg: "bg-orange-500/15", text: "text-orange-400" },
  urgent: { bg: "bg-red-500/15", text: "text-red-400" },
};

const priorityDotColor: Record<string, string> = {
  low: "bg-muted-foreground",
  medium: "bg-blue-500",
  high: "bg-orange-500",
  urgent: "bg-red-500",
};

/** Inner card content — shared between inline + overlay */
export function TaskCardContent({
  task,
  assigneeName,
  assigneeNames = [],
  className = "",
  compact = false,
}: {
  task: Task;
  assigneeName?: string;
  assigneeNames?: string[];
  className?: string;
  compact?: boolean;
}) {
  const { data: labels = [] } = useLabels();
  const isOverdue =
    task.deadline && task.status !== "done" && isPast(parseISO(task.deadline));
  const badge = priorityBadge[task.priority];

  // Use assigneeNames array, fallback to single assigneeName
  const names = assigneeNames.length > 0 ? assigneeNames : (assigneeName ? [assigneeName] : []);

  // Labels — limit to 2 in comfortable, 0 in compact
  const taskLabels = (task.labels || []).map((id) => labels.find((l) => l.id === id)).filter(Boolean) as Label[];
  const displayLabels = compact ? [] : taskLabels.slice(0, 2);
  const extraLabels = compact ? 0 : taskLabels.length - displayLabels.length;

  // Subtasks
  const subtasks = task.subtasks || [];
  const completedSub = subtasks.filter((s) => s.completed).length;
  const hasSubs = !compact && subtasks.length > 0;
  const subProgress = hasSubs ? Math.round((completedSub / subtasks.length) * 100) : 0;

  // Attachments
  const attachmentCount = (task.attachments || []).length;

  // ── COMPACT MODE: single-line card with priority border + title + assignee ──
  if (compact) {
    return (
      <div
        className={`rounded-md border border-border bg-card border-l-[3px] h-9 flex items-center gap-2 px-2.5 transition-all duration-200 hover:border-border/80 hover:shadow-sm ${priorityColors[task.priority]} ${className}`}
      >
        <p className="flex-1 text-sm font-medium text-foreground truncate">{task.title}</p>
        {names.length > 0 && (
          <div
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[9px] font-medium text-foreground"
            title={names[0]}
          >
            {names[0].charAt(0).toUpperCase()}
          </div>
        )}
      </div>
    );
  }

  // ── COMFORTABLE MODE ──
  return (
    <div
      className={`rounded-lg border border-border bg-card p-3 border-l-[3px] transition-all duration-200 max-h-[140px] overflow-hidden hover:border-border/80 hover:shadow-md hover:shadow-black/10 ${priorityColors[task.priority]} ${className}`}
    >
      {/* Title */}
      <p className="text-sm font-semibold text-foreground leading-snug line-clamp-2">{task.title}</p>

      {/* Row 1: Labels */}
      {displayLabels.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {displayLabels.map((label) => (
            <span
              key={label.id}
              className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${label.bgClass} ${label.textClass}`}
            >
              {label.name}
            </span>
          ))}
          {extraLabels > 0 && (
            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-medium bg-muted text-muted-foreground">
              +{extraLabels}
            </span>
          )}
        </div>
      )}

      {/* Subtask progress — thin bar only */}
      {hasSubs && (
        <div className="mt-1.5 h-1 rounded-full bg-muted overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${subProgress}%` }}
          />
        </div>
      )}

      {/* Row 2: Metadata */}
      <div className="mt-2 flex items-center gap-1.5 flex-wrap">
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${badge.bg} ${badge.text}`}>
          {task.priority}
        </span>
        {isOverdue && (
          <span className="flex items-center gap-0.5 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-400">
            <AlertTriangle size={9} />
            Overdue
          </span>
        )}
        {task.deadline && !isOverdue && (
          <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
            <Calendar size={9} />
            {format(parseISO(task.deadline), "MMM d")}
          </span>
        )}
        {attachmentCount > 0 && (
          <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
            <Paperclip size={9} /> {attachmentCount}
          </span>
        )}

        {/* Assignee avatars — max 2 + overflow */}
        {names.length > 0 && (
          <div className="ml-auto flex items-center">
            {names.slice(0, 2).map((name, i) => (
              <div
                key={i}
                className={`flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[9px] font-medium text-foreground border-2 border-card ${i > 0 ? "-ml-1.5" : ""}`}
                title={name}
              >
                {name.charAt(0).toUpperCase()}
              </div>
            ))}
            {names.length > 2 && (
              <div className="flex h-5 items-center justify-center rounded-full bg-muted px-1.5 -ml-1.5 text-[9px] font-medium text-muted-foreground border-2 border-card">
                +{names.length - 2}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
