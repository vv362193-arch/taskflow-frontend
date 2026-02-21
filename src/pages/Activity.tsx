import { useState, useMemo } from "react";
import { format, isToday, isYesterday, formatDistanceToNow } from "date-fns";
import { useActivities } from "@/hooks/useActivities";
import { useAuth } from "@/contexts/AuthContext";
import { ActivityEvent } from "@/lib/activity";

type Filter = "all" | "mine" | "tasks" | "comments" | "members";

const FILTER_OPTIONS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "mine", label: "My Activity" },
  { value: "tasks", label: "Task Updates" },
  { value: "comments", label: "Comments" },
  { value: "members", label: "Members" },
];

function groupByDate(events: ActivityEvent[]): { label: string; events: ActivityEvent[] }[] {
  const groups: Record<string, ActivityEvent[]> = {};
  events.forEach((e) => {
    const date = new Date(e.createdAt);
    let label: string;
    if (isToday(date)) label = "Today";
    else if (isYesterday(date)) label = "Yesterday";
    else label = format(date, "MMM d, yyyy");
    if (!groups[label]) groups[label] = [];
    groups[label].push(e);
  });
  return Object.entries(groups).map(([label, events]) => ({ label, events }));
}

export default function Activity() {
  const { user } = useAuth();
  const activities = useActivities();
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    switch (filter) {
      case "mine":
        return activities.filter((a) => a.userId === user?.id);
      case "tasks":
        return activities.filter((a) =>
          ["task_created", "task_moved", "task_assigned", "task_completed"].includes(a.action)
        );
      case "comments":
        return activities.filter((a) => a.action === "comment_added");
      case "members":
        return activities.filter((a) => a.action === "member_invited");
      default:
        return activities;
    }
  }, [activities, filter, user]);

  const groups = useMemo(() => groupByDate(filtered), [filtered]);

  return (
    <div className="p-8 page-enter max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-foreground">Activity</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">A chronological feed of all project events.</p>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 mb-6 p-1 rounded-lg bg-secondary w-fit">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setFilter(opt.value)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === opt.value
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Feed */}
      {groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 py-20 gap-3">
          <p className="text-sm font-medium text-foreground">No activity yet</p>
          <p className="text-xs text-muted-foreground">Events will appear here as you use the app.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(({ label, events }) => (
            <div key={label}>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">{label}</p>
              <div className="space-y-2">
                {events.map((event) => (
                  <ActivityItem key={event.id} event={event} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ActivityItem({ event }: { event: ActivityEvent }) {
  return (
    <div className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-secondary/50 transition-colors">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary mt-0.5">
        {event.userInitial}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground leading-snug">{event.details}</p>
        {event.taskTitle && (
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
            Task: {event.taskTitle}
          </p>
        )}
      </div>
      <span className="shrink-0 text-[11px] text-muted-foreground whitespace-nowrap mt-0.5">
        {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
      </span>
    </div>
  );
}
