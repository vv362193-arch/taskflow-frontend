import { useState, useMemo, useCallback } from "react";
import { Task } from "@/lib/api";
import { Project } from "@/hooks/useProjects";
import { ChevronLeft, ChevronRight, X, AlertTriangle } from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isPast,
  isToday,
  getDay,
} from "date-fns";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AnimatePresence, motion } from "framer-motion";

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-zinc-500",
  medium: "bg-blue-500",
  high: "bg-amber-500",
  urgent: "bg-red-500",
};

const PRIORITY_BORDER: Record<string, string> = {
  low: "border-l-zinc-500",
  medium: "border-l-blue-500",
  high: "border-l-amber-500",
  urgent: "border-l-red-500",
};

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  todo: { bg: "bg-muted", text: "text-muted-foreground", label: "To Do" },
  in_progress: { bg: "bg-blue-500/15", text: "text-blue-400", label: "In Progress" },
  review: { bg: "bg-amber-500/15", text: "text-amber-400", label: "Review" },
  done: { bg: "bg-emerald-500/15", text: "text-emerald-400", label: "Done" },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

interface DashboardCalendarProps {
  tasks: Task[];
  projects: Project[];
  userId: string;
  projectMap: Record<string, string>;
  onOpenTask: (task: Task) => void;
  onNavigateToBoard: (projectId: string) => void;
}

export default function DashboardCalendar({
  tasks,
  projects,
  userId,
  projectMap,
  onOpenTask,
  onNavigateToBoard,
}: DashboardCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [direction, setDirection] = useState(0); // -1 prev, 1 next

  // Build task map: date string → tasks
  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    tasks.forEach((t) => {
      if (t.deadline) {
        if (!map[t.deadline]) map[t.deadline] = [];
        map[t.deadline].push(t);
      }
    });
    return map;
  }, [tasks]);

  // Build project deadline map
  const projectDeadlines = useMemo(() => {
    const map: Record<string, Project[]> = {};
    projects.forEach((p) => {
      if (p.deadline) {
        if (!map[p.deadline]) map[p.deadline] = [];
        map[p.deadline].push(p);
      }
    });
    return map;
  }, [projects]);

  // Generate calendar grid (6 rows, starts Monday)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

    const days: Date[] = [];
    let day = calStart;
    while (day <= calEnd) {
      days.push(day);
      day = addDays(day, 1);
    }
    // Ensure 6 rows (42 cells)
    while (days.length < 42) {
      days.push(addDays(days[days.length - 1], 1));
    }
    return days;
  }, [currentMonth]);

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");

  // Current week detection
  const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
  const currentWeekEnd = endOfWeek(today, { weekStartsOn: 1 });

  const isInCurrentWeek = (d: Date) => d >= currentWeekStart && d <= currentWeekEnd;

  const navigateMonth = useCallback((dir: number) => {
    setDirection(dir);
    setCurrentMonth((prev) => dir > 0 ? addMonths(prev, 1) : subMonths(prev, 1));
    setSelectedDay(null);
    setShowMonthPicker(false);
  }, []);

  const goToToday = useCallback(() => {
    setDirection(0);
    setCurrentMonth(new Date());
    setSelectedDay(null);
    setShowMonthPicker(false);
  }, []);

  const selectMonth = useCallback((monthIndex: number) => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), monthIndex, 1));
    setShowMonthPicker(false);
    setSelectedDay(null);
  }, [currentMonth]);

  const handleDayClick = useCallback((day: Date) => {
    setSelectedDay((prev) => prev && isSameDay(prev, day) ? null : day);
  }, []);

  // Selected day tasks
  const selectedDayData = useMemo(() => {
    if (!selectedDay) return { tasks: [], projects: [] };
    const key = format(selectedDay, "yyyy-MM-dd");
    return {
      tasks: tasksByDate[key] || [],
      projects: projectDeadlines[key] || [],
    };
  }, [selectedDay, tasksByDate, projectDeadlines]);

  const isMyTask = (t: Task) => {
    const ids = t.assignee_ids?.length ? t.assignee_ids : t.assignee_id ? [t.assignee_id] : [];
    return ids.includes(userId);
  };

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      {/* Calendar header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-1">
          <button
            onClick={() => navigateMonth(-1)}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => setShowMonthPicker(!showMonthPicker)}
            className="px-3 py-1 rounded-lg text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            {format(currentMonth, "MMMM yyyy")}
          </button>
          <button
            onClick={() => navigateMonth(1)}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <button
          onClick={goToToday}
          className="text-xs font-medium text-primary hover:text-primary/80 transition-colors px-2 py-1 rounded-md hover:bg-primary/10"
        >
          Today
        </button>
      </div>

      {/* Month picker dropdown */}
      <AnimatePresence>
        {showMonthPicker && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-b border-border"
          >
            <div className="grid grid-cols-4 gap-1.5 p-3">
              {MONTHS.map((m, i) => (
                <button
                  key={m}
                  onClick={() => selectMonth(i)}
                  className={cn(
                    "rounded-lg py-2 text-xs font-medium transition-colors",
                    currentMonth.getMonth() === i
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 border-b border-border">
        {WEEKDAYS.map((d, i) => (
          <div
            key={d}
            className={cn(
              "py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground",
              (i === 5 || i === 6) && "bg-white/[0.02]"
            )}
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={format(currentMonth, "yyyy-MM")}
          initial={{ opacity: 0, x: direction * 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -30 }}
          transition={{ duration: 0.2 }}
          className="grid grid-cols-7"
        >
          {calendarDays.map((day, idx) => {
            const key = format(day, "yyyy-MM-dd");
            const dayTasks = tasksByDate[key] || [];
            const dayProjects = projectDeadlines[key] || [];
            const inMonth = isSameMonth(day, currentMonth);
            const isT = isToday(day);
            const isSelected = selectedDay ? isSameDay(day, selectedDay) : false;
            const dayOfWeek = ((getDay(day) + 6) % 7); // Mon=0
            const isWeekend = dayOfWeek >= 5;
            const inCurWeek = isInCurrentWeek(day) && isSameMonth(day, today);

            // Has overdue incomplete tasks
            const hasOverdue = dayTasks.some(
              (t) => t.status !== "done" && isPast(parseLocalDate(t.deadline!)) && !isToday(parseLocalDate(t.deadline!))
            );

            const totalItems = dayTasks.length + dayProjects.length;

            return (
              <button
                key={idx}
                onClick={() => handleDayClick(day)}
                className={cn(
                  "relative min-h-[80px] border-b border-r border-border p-1 text-left transition-colors flex flex-col",
                  isWeekend && "bg-white/[0.02]",
                  inCurWeek && "border-l-2 border-l-primary/30",
                  !inCurWeek && "border-l border-l-transparent",
                  isSelected && "bg-primary/10",
                  !isSelected && "hover:bg-white/[0.04]",
                )}
              >
                {/* Day number */}
                <div className="flex items-center gap-1 mb-0.5">
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium",
                      isT && "bg-primary text-primary-foreground",
                      !isT && inMonth && (hasOverdue ? "text-red-400" : "text-foreground"),
                      !isT && !inMonth && "text-muted-foreground/40",
                    )}
                  >
                    {format(day, "d")}
                  </span>
                  {totalItems > 0 && !isT && (
                    <span className="h-1 w-1 rounded-full bg-primary/60" />
                  )}
                </div>

                {/* Task pills */}
                <div className="flex-1 space-y-0.5 overflow-hidden">
                  {dayProjects.slice(0, 1).map((p) => (
                    <div
                      key={p.id}
                      className="truncate rounded bg-primary/10 px-1 py-0.5 text-[9px] font-medium text-primary leading-tight"
                    >
                      📁 {p.name}
                    </div>
                  ))}
                  {dayTasks.slice(0, dayProjects.length > 0 ? 2 : 3).map((t) => {
                    const truncTitle = t.title.length > 15 ? t.title.slice(0, 15) + "…" : t.title;
                    return (
                      <div
                        key={t.id}
                        className={cn(
                          "truncate rounded px-1.5 py-0.5 text-[9px] leading-tight border-l-2",
                          "bg-muted/60",
                          PRIORITY_BORDER[t.priority] || "border-l-zinc-500",
                          isMyTask(t) ? "text-foreground/90 font-medium" : "text-foreground/50"
                        )}
                      >
                        {truncTitle}
                      </div>
                    );
                  })}
                  {totalItems > 3 && (
                    <span className="text-[9px] text-muted-foreground px-1">
                      +{totalItems - 3} more
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </motion.div>
      </AnimatePresence>

      {/* Selected day panel */}
      <AnimatePresence>
        {selectedDay && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border bg-popover p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">
                  {selectedDayData.tasks.length + selectedDayData.projects.length > 0
                    ? `Tasks due ${format(selectedDay, "MMM d")}`
                    : `No tasks due ${format(selectedDay, "MMM d")}`}
                </h3>
                <button
                  onClick={() => setSelectedDay(null)}
                  className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  <X size={14} />
                </button>
              </div>

              <ScrollArea className="max-h-[260px]">
                <div className="space-y-1.5">
                  {/* Project deadlines */}
                  {selectedDayData.projects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => onNavigateToBoard(p.id)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-accent transition-colors"
                    >
                      <span className="text-sm">📁</span>
                      <span className="flex-1 text-sm font-medium text-foreground truncate">
                        {p.name} <span className="text-muted-foreground font-normal">due</span>
                      </span>
                    </button>
                  ))}

                  {/* Tasks */}
                  {selectedDayData.tasks.map((t) => {
                    const badge = STATUS_BADGE[t.status];
                    const mine = isMyTask(t);
                    return (
                      <button
                        key={t.id}
                        onClick={() => onOpenTask(t)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-accent transition-colors",
                          !mine && "opacity-60"
                        )}
                      >
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", PRIORITY_COLORS[t.priority])} />
                        <span className="flex-1 text-sm text-foreground truncate">{t.title}</span>
                        <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground">
                          {projectMap[t.project_id] || "—"}
                        </span>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", badge.bg, badge.text)}>
                          {badge.label}
                        </span>
                      </button>
                    );
                  })}

                  {selectedDayData.tasks.length === 0 && selectedDayData.projects.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-4">Nothing scheduled.</p>
                  )}
                </div>
              </ScrollArea>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
